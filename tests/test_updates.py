"""No network required. Confirm revisions are validated before replacing a report."""
import json
import subprocess
import sys
import tempfile
import unittest
from hashlib import sha256
from pathlib import Path
from unittest.mock import patch

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'tools'))
import server
from filings import TEAM, parse, sketch

SOURCE='2026_hungarian_grand_prix_-_car_presentation_submissions.pdf'
REVISED=SOURCE.replace('.pdf','_v2.pdf')
RAW=b'%PDF-1.7\nfixture'
INDEX=('<a href="/system/files/decision-document/'+SOURCE+'">file</a>').encode()

def fixture(name=SOURCE,data=RAW):
    teams={id:[] for id in TEAM.values()}
    teams['fer']=[[8,1,'Rear Wing','Local load']]
    return {'file':name,'teams':teams,'date':'2026-07-24','hash':sha256(data).hexdigest(),
            'matches':{'fer':{'1':'twin'}}}

class CheckUpdates(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.cache=Path(tmp.name)/'updates.json'
        self.service=server.Updates(self.cache)

    def test_existing_edition_does_not_need_a_pdf_parser(self):
        self.service.bundled[SOURCE]=sha256(RAW).hexdigest()
        with patch.object(server,'parse') as parser:
            self.service.ingest(SOURCE,RAW)
            parser.assert_not_called()
        self.assertFalse(self.cache.exists())

    def test_new_and_revised_filings_are_cached_and_deduplicated(self):
        with patch.object(server,'parse',side_effect=fixture) as parser:
            self.service.ingest(SOURCE,RAW)
            self.service.ingest(SOURCE,RAW)
            self.assertEqual(parser.call_count,1)
            self.service.ingest(REVISED,RAW+b'2')
        self.assertEqual(list(self.service.extra),[REVISED])
        recovered=server.Updates(self.cache)
        self.assertEqual(recovered.query(False)['reports'],[fixture(REVISED,RAW+b'2')])
        with patch.object(server,'fetch',side_effect=OSError):
            state=recovered.query(True)
            self.assertEqual(state['state'],'offline')
            self.assertEqual(len(state['reports']),1)
        recovered.bundled[SOURCE]=sha256(RAW).hexdigest()
        recovered.ingest(SOURCE,RAW)
        self.assertFalse(recovered.extra)

    def test_page_polling_is_rate_limited(self):
        with patch.object(server,'fetch',side_effect=[INDEX,RAW]) as fetch, \
             patch.object(server,'parse',side_effect=fixture),patch.object(server.time,'sleep') as delay:
            first=self.service.query(True)
            self.assertEqual(first['state'],'fresh')
            self.assertEqual(first,self.service.query(True))
            self.assertEqual(fetch.call_count,2)
            delay.assert_called_once()
            self.assertGreaterEqual(delay.call_args.args[0],10)

    def test_unrecognised_response_keeps_last_good_snapshot(self):
        with patch.object(server,'parse',side_effect=fixture):
            self.service.ingest(SOURCE,RAW)
        before=self.cache.read_bytes()
        broken=fixture()
        del broken['teams']['aud']
        with patch.object(server,'parse',return_value=broken),patch.object(server,'fetch',side_effect=[INDEX,RAW+b'3']), \
             patch.object(server.time,'sleep'):
            self.assertEqual(self.service.query(True)['state'],'review')
        self.assertEqual(self.cache.read_bytes(),before)
        self.assertEqual(self.service.query(False)['reports'],[fixture()])
        for name,data in [('../'+SOURCE,RAW),(SOURCE,b'<html>')]:
            with self.assertRaises(ValueError):self.service.ingest(name,data)
        self.cache.write_text('bad JSON')
        self.assertFalse(server.Updates(self.cache).extra)

    def test_unknown_teams_out_of_order_rows_and_invalid_sketches_rejected(self):
        for mutate in [lambda f:f['teams'].update({'mystery':[]}),
                       lambda f:f['teams']['fer'].append([10,1,'Front Wing','Flow']),
                       lambda f:f['matches']['fer'].update({'3':'not-a-template'}),
                       lambda f:f.update({'date':'2026-02-30'})]:
            item=fixture()
            mutate(item)
            with self.assertRaises(ValueError):server.validate(item)

    def test_no_automatic_geometry_for_uncertain_or_removed_parts(self):
        self.assertEqual(sketch('Halo','A winglet added to the halo pillar'),'post')
        self.assertEqual(sketch('Cooling Louvres','Larger cooling louvres'),'louvre')
        self.assertIsNone(sketch('Halo','Removed winglet from the halo'))
        self.assertIsNone(sketch('Halo','New fairing profile'))
        self.assertIsNone(sketch('Rear Wing','Winglets removed from rear wing'))
        self.assertIsNone(sketch('Floor Board','Alternative shape'))

    def test_current_listing_is_an_f1_pdf_or_a_review_event(self):
        self.assertEqual(server.ENTRY.findall(INDEX.decode()),[SOURCE])
        self.assertEqual(server.ENTRY.findall(INDEX.decode().replace('2026','2027')),[SOURCE.replace('2026','2027')])
        self.assertEqual(server.ENTRY.findall(INDEX.decode().replace('/system','https://example.invalid/system')),[])
        with patch.object(server,'fetch',return_value=b'Empty'):
            self.assertEqual(self.service.query(True)['state'],'review')
        with patch.object(server,'fetch',side_effect=subprocess.TimeoutExpired('curl',28)):
            self.assertEqual(server.Updates(self.cache).query(True)['state'],'offline')

    @unittest.skipUnless((ROOT/'cache'/SOURCE).is_file(),'requires a local copy of the FIA originals')
    def test_original_pdfs_reproduce_the_bundled_index(self):
        source=json.loads(server.INDEX_FILE.read_bytes())
        for r in source:
            with self.subTest(file=r['file']):
                raw=(ROOT/'cache'/r['file']).read_bytes()
                parsed=server.validate(parse(r['file'],raw))
                for key in ('date','file','hash'):self.assertEqual(parsed[key],r[key])
                self.assertEqual(parsed['teams'],{k:[row[:4] for row in rows] for k,rows in r['teams'].items()})

if __name__=='__main__':unittest.main()
