"""Render 5.7s assembly Foley from the actual 5s / 30 Hz transport tracks.

Usage: python tools/intro-foley.py <48kHz PCM WAV directory> <output.wav> [cue.json]
Recorded CC0 machines and hand tools; historical CC BY 4.0 engine recording
only after assembly. Source names/links in CREDITS.md. No musical layers.
"""
import array
import json
import math
import sys
import wave
from pathlib import Path

src, out = map(Path,sys.argv[1:3])
SR=48000
ANIMATION_SECONDS=5
AUDIO_SECONDS=5.7
N=round(AUDIO_SECONDS*SR)
L=[0.]*N
R=[0.]*N
CL=[0.]*N
CR=[0.]*N
EL=[0.]*N
ER=[0.]*N
sources={}
cues=[]
tracks=json.loads((Path(__file__).resolve().parent.parent/"assets/intro/assembly.json").read_text(encoding="utf-8"))


def sound(name):
    if name not in sources:
        with wave.open(str(src/(name+".wav")),"rb") as f:
            assert f.getframerate()==SR and f.getsampwidth()==2
            ch=f.getnchannels()
            assert ch in (1,2)
            a=array.array("h",f.readframes(f.getnframes()))
            sources[name]=[sum(a[i:i+ch])/(32768*ch) for i in range(0,len(a),ch)]
    return sources[name]


def smooth(a,b,x):
    q=max(0.,min(1.,(x-a)/(b-a)))
    return q*q*(3-2*q)


def filtered(frames,hp,lp,body):
    dc=lo=lo2=thick=0.
    h=1-math.exp(-2*math.pi*hp/SR)
    l=1-math.exp(-2*math.pi*lp/SR)
    p=1-math.exp(-2*math.pi*230/SR)
    for v in frames:
        dc+=h*(v-dc)
        hi=v-dc
        lo+=l*(hi-lo)
        lo2+=l*(lo-lo2)
        thick+=p*(lo2-thick)
        yield lo2+body*thick


def soften_screw_edges(frames):
    # Only actual socket and ratchet recordings get a narrow gentle
    # peaking cut, centered on the sharp upper-mid ringing. Other
    # pneumatic, carrier, workshop and engine textures are untouched.
    A=10**(-4.5/40)
    w=2*math.pi*2750/SR
    alpha=math.sin(w)/(2*1.25)
    a0=1+alpha/A
    b0=(1+alpha*A)/a0;b1=-2*math.cos(w)/a0;b2=(1-alpha*A)/a0
    a1=-2*math.cos(w)/a0;a2=(1-alpha/A)/a0
    x1=x2=y1=y2=0.
    for x in frames:
        y=b0*x+b1*x1+b2*x2-a1*y1-a2*y2
        yield y
        x2,x1=x1,x;y2,y1=y1,y


def cut(name,start,dur,rate=1.):
    a=sound(name)
    j=start*SR
    samples=[]
    for i in range(round(dur*SR)):
        k=int(j)
        if k+1>=len(a):
            break
        u=j-k
        samples.append(a[k]*(1-u)+a[k+1]*u)
        j+=rate
    return samples


# Only existing heavy frame/bulkhead/gearbox seating thuds and actual
# metal closure recordings are raised. Carbon trim, screw clicks, wheel
# tools, movement, air releases, workshop and engine are not raised.
metal_boost={
    "survival cell seat / latch":("hydraulic",2.2),
    "support table raises seat / latch":("latch",1.9),
    "V6 cam covers illustrative internal seat":("latch",1.9),
    "power unit / electric module seat / latch":("hydraulic",2.2),
    "gearbox input shaft illustrative internal seat":("latch",1.9),
    "gearbox rear casing illustrative internal seat":("hydraulic",2.2),
    "gearbox seat / latch":("hydraulic",2.2),
    "floor sustained fitting":("latch",1.9),
    "floor seat / latch":("hydraulic",2.2),
    "rear cell structure seat / latch":("hydraulic",2.2),
    "rear brake - far seat / latch":("latch",1.9),
    "engine cover / exhaust seat / latch":("hydraulic",2.2),
}


def transient_offset(rendered):
    # Detect the first dominant local maximum on the 4 ms RMS envelope
    # of the actual filtered, EQ'ed, faded recorded waveform. A frame
    # starts at the chosen audible attack, not the arbitrary source-file
    # cut. For a ratchet burst this is its first meaningful click, not
    # the strongest of its later clicks.
    hop=round(.004*SR)
    bins=[]
    for i in range(0,len(rendered),hop):
        q=rendered[i:i+hop]
        bins.append(math.sqrt(sum(x*x for x in q)/len(q)))
    peak=max(bins)
    candidate=next((i for i,v in enumerate(bins)
                    if v>=.64*peak and
                    (i==0 or v>=bins[i-1]) and
                    (i==len(bins)-1 or v>=bins[i+1])),
                   max(range(len(bins)),key=bins.__getitem__))
    attack=candidate
    while attack>0 and bins[attack-1]>=.32*bins[candidate]:
        attack-=1
    # 4ms block center for the peak, block start for the onset.
    return min(len(rendered)-1,candidate*hop+hop//2)/SR,attack*hop/SR


def mix(label,kind,keys,name,t,start,dur,rms,pan=0,lp=1850,body=.25,fi=.014,fo=.06,rate=1.,env=None,hp=45,target_frame=None):
    a=list(filtered(cut(name,start,dur,rate),hp,lp,body))
    if not a:
        raise ValueError(name)
    if name in ("socket","ratchet","ratchet2"):
        a=list(soften_screw_edges(a))
        fi=max(.011,fi)
    gain=rms/max(.0001,math.sqrt(sum(x*x for x in a)/len(a)))
    foreground=kind in ("contact","accent","internal-contact","track-contact")
    dest_l,dest_r=(CL,CR) if foreground else (L,R)
    # Final listening revision: the individual tightening sounds were
    # too forward. Trim only actual socket/ratchet foreground and the
    # wheel-gun contacts. Other joints, hydraulic movement, travel,
    # ambience and the completed engine retain exactly their own gain.
    trim_db=0.
    if foreground and name in ("socket","ratchet","ratchet2"):
        trim_db=-4.
    elif foreground and "wheel/hub" in label and name in ("heavy","airlow"):
        trim_db=-3.
    boost_db=0.
    if foreground and label in metal_boost:
        source_name,boost_db=metal_boost[label]
        assert source_name==name and trim_db==0.,label
    trim=10**((trim_db+boost_db)/20)
    l,r=math.sqrt((1-pan)/2),math.sqrt((1+pan)/2)
    # Build actual rendered source prior to placing it in the timeline.
    # This keeps the pre-existing gain/EQ/softening and only changes
    # placement to correct recorded sample transient latency.
    rendered=[]
    for i,x in enumerate(a):
        sec=i/SR
        y=math.tanh(x*gain)*smooth(0,fi,sec)*(1-smooth(dur-fo,dur,sec))*trim
        if env:
            y*=env(sec)
        rendered.append(y)
    metadata={}
    peak_offset=0.
    if foreground and target_frame is not None:
        peak_offset,onset_offset=transient_offset(rendered)
        target=target_frame/30
        old_time=t
        t=max(0.,target-peak_offset)
        sample_at=round(t*SR)/SR
        metadata={
            "alignedSeatFrame":target_frame,"alignedSeatSeconds":round(target,5),
            "sourcePeakOffsetSeconds":round(peak_offset,5),
            "sourceOnsetOffsetSeconds":round(onset_offset,5),
            "previousNominalStartSeconds":round(old_time,5),
            "beforePeakErrorMs":round((old_time+peak_offset-target)*1000,2),
            "alignedPeakErrorMs":round((sample_at+peak_offset-target)*1000,2),
            "onsetLeadMs":round(max(0.,peak_offset-onset_offset)*1000,1)
        }
    start_sample=round(t*SR)
    for i,y in enumerate(rendered):
        k=start_sample+i
        if k>=N:
            break
        # Suppress excessive leading recorded slack if a very delayed
        # sample attack required more than 45ms of pre-roll. The aligned
        # dominant attack itself is unchanged.
        if metadata and peak_offset>.045:
            y*=smooth(peak_offset-.045,peak_offset-.009,i/SR)
        dest_l[k]+=l*y
        dest_r[k]+=r*y
    cues.append({"label":label,"kind":kind,"tracks":keys,"source":name,
                 "start":round(t,4),"duration":round(min(AUDIO_SECONDS-t,dur),4),
                 "pan":pan,"sourceStart":start,"trimDb":trim_db,
                 "metalSeatBoostDb":boost_db,**metadata})


def stereo_mix(label,kind,name,t,start,dur,rms,lp=3200,body=.25,fi=.025,fo=.12,hp=45):
    # Wide real stereo recordings form the room and the final engine
    # perspective. Unlike the localized travel/contact clips, they are
    # not collapsed to a single point source.
    with wave.open(str(src/(name+".wav")),"rb") as f:
        assert f.getframerate()==SR and f.getsampwidth()==2 and f.getnchannels()==2
        f.setpos(round(start*SR))
        data=array.array("h",f.readframes(round(dur*SR)))
    a=list(filtered((v/32768 for v in data[0::2]),hp,lp,body))
    b=list(filtered((v/32768 for v in data[1::2]),hp,lp,body))
    gain=rms/max(.0001,math.sqrt((sum(x*x for x in a)+sum(x*x for x in b))/(len(a)+len(b))))
    dest_l,dest_r=(EL,ER) if kind=="reveal" else (L,R)
    for i,(l,r) in enumerate(zip(a,b)):
        k=round(t*SR)+i
        if k>=N:break
        v=smooth(0,fi,i/SR)*(1-smooth(dur-fo,dur,i/SR))
        dest_l[k]+=math.tanh(l*gain)*v
        dest_r[k]+=math.tanh(r*gain)*v
    cues.append({"label":label,"kind":kind,"tracks":[],"source":name,
                 "start":round(t,4),"duration":round(min(AUDIO_SECONDS-t,dur),4),
                 "pan":"recorded stereo","sourceStart":start})


def sample(rows,t):
    for l,r in zip(rows,rows[1:]):
        if t<=r[0]:
            w=max(0,min(1,(t-l[0])/(r[0]-l[0])))
            return [l[j]+w*(r[j]-l[j]) for j in range(1,4)]
    return rows[-1][1:4]


# Sample original pose tracks, then identify first travel and near-seat.
# 2.5cm tolerance avoids mistaking the later shared stage descent for
# individual assembly arrival. The sound does not imply extra moving parts.
positions={k:[sample(v,t) for t in range(150)] for k,v in tracks.items() if k not in ("camera","key","strip")}
spans=[]
track_seats=[]


def span(keys,phase_start=0,phase_end=115):
    s=positions[keys[0]]
    a,b=s[phase_start],s[phase_end]
    start=next((i for i in range(phase_start,phase_end+1)
                if math.dist(s[i],a)>.025),phase_start)
    end=next((i for i in range(start,phase_end+1)
              if math.dist(s[i],b)<=.025),phase_end)
    return start,end,s


# The actual group motion controls four acoustic perspectives. Each role
# has one continuous recorded mechanism; overlapping group movement
# modulates it rather than restarting an identical sound per mesh.
# Separate mass, pressure, electric carrier and rear tooling by space and
# timbre, not by stacking equally loud micro-events.
lane_specs={
    "central hydraulic carrier":("hydraulic",29.0,.145,1100,.58,0,.95),
    "left pneumatic transport":("pneumatic",.12,.091,1900,.20,-.52,.82),
    "right electric carrier":("lift",1.32,.097,1750,.30,.49,.97),
    "rear axle tooling":("motor",21.85,.090,2050,.20,.18,.83),
}
lanes={role:[] for role in lane_specs}

def role_for(label,travel,pan):
    if ("suspension" in label or "brake" in label or "wheel" in label):
        return "rear axle tooling"
    if label in ("survival cell","battery","power unit / electric module","gearbox","support table raises","support table lowering","engine cover / exhaust"):
        return "central hydraulic carrier"
    if (label=="floor" or label=="lower cell structure" or "near" in label or label.startswith("cell carrier")):
        return "left pneumatic transport"
    return "right electric carrier"

# Preserve foreground hierarchy: large mounting joints and the major
# closures lead. Small simultaneous fasteners are audible at their own
# location but do not compete at full volume.
secondary={
    "front suspension - far","rear suspension - near","front brake - far",
    "rear brake - near","camera assembly","mirror - near","mirror - far",
    "rain light","rear wheel/hub - far","front wheel/hub - near"
}
contact_source={
    "weight":("hydraulic",[5.015,5.27,4.75],.24,.152,1050,.70),
    "socket":("socket",[1.46,2.22,3.72,4.41,5.07,5.71,6.42,7.06,7.71,8.41,9.06,9.76,10.36,11.12],.19,.100,2350,.22),
    "tab":("latch",[.35,8.22,25.70,31.55,33.88,47.45,59.26,60.97],.145,.081,2100,.24),
    "fastener":("ratchet2",[.13,1.23,2.23,3.26,4.40,4.93],.29,.120,2050,.28),
    "brake":("ratchet2",[.13,1.23,2.23,3.26,4.40,4.93],.23,.106,2180,.28),
    "gun":("airlow",[.965,1.375,1.745],.21,.176,2350,.28),
    "quick":("heavy",[.075,.15,.355],.16,.126,2050,.37),
    "release":("pneumatic",[.15,1.7,2.16],.20,.076,1500,.30),
}


def event(label,keys,travel="light",contact="tab",pan=0,weight=1.,phase_start=0,phase_end=115,contact_slip=0,variation=0):
    start,seat,poses=span(keys,phase_start,phase_end)
    assert seat>=start
    # Group motion remains completely represented by its role, with
    # a weight derived from original displacement, not an invented tempo.
    role=role_for(label,travel,pan)
    speeds=[math.dist(poses[i],poses[max(0,i-1)]) for i in range(150)]
    peak=max(speeds[start:seat+1]+[.001])
    lanes[role].append((label,keys,start,seat,speeds,peak,weight))
    typ,choices,cd,level,lp,body=contact_source[contact]
    sec=seat/30+contact_slip
    foreground=.53 if label in secondary else 1.
    if "withdraw" in label:
        foreground=.65
    # Preserve the original geometric seating and source onset; let the
    # longer real tool response span adjacent motions instead of plinks.
    mix(label+" seat / latch","contact",keys,typ,max(0,sec-.02),
        choices[variation%len(choices)],cd,level*weight*foreground,
        max(-.52,min(.52,pan*1.40)),lp,body,.008,.072,.91+.024*(variation%4),target_frame=seat)
    spans.append({"group":label,"tracks":keys,"firstTravelFrame":start,"seatFrame":seat,
                  "seatSeconds":round(seat/30,4),"contactOffsetSeconds":contact_slip})
    for key in keys:
        fs,cs,_=span([key],phase_start,phase_end)
        track_seats.append({"group":label,"track":key,"firstTravelFrame":fs,"seatFrame":cs,
                            "primary":key==keys[0]})



# One actual workshop recording maintains audible space underneath every
# operation, but is well behind the close-up tool sounds.
stereo_mix("Workshop continuous field ambience","ambient","workshop",0,4.6,5.15,.022,1800,.22,.035,.30)

# Physical groups: where objects share one motion (e.g. wing and endplates),
# use one coordinated acoustic cue rather than counting invisible fasteners.
groups=[
 ("survival cell",["cell-core"],"heavy","weight",-.15,.93),
 ("support table raises",["table"],"lift","tab",0,.72,0,100),
 ("battery",["battery"],"heavy","socket",.24,.84),
 ("lower cell structure",["cell-lower"],"lift","fastener",-.26,.86),
 ("power unit / electric module",["v6","electric-P"],"heavy","weight",.11,1.17),
 ("turbo / induction module",["turbo"],"light","socket",.11,.82),
 ("gearbox",["gearbox"],"heavy","weight",.08,.94),
 ("floor",["floor"],"lift","weight",.23,.86),
 ("front suspension - near",["front-suspension-N"],"piston","fastener",-.34,.80),
 ("front suspension - far",["front-suspension-P"],"piston","brake",.30,.75,0,115,.012),
 ("cockpit",["cockpit"],"light","socket",0,.81),
 ("rear suspension - near",["rear-suspension-N"],"piston","fastener",-.29,.80),
 ("rear suspension - far",["rear-suspension-P"],"piston","brake",.31,.73,0,115,.012),
 ("rear cell structure",["cell-rear"],"lift","weight",.10,.80),
 ("Halo",["halo"],"light","socket",0,.78),
 ("front brake - near",["brakes-N-F"],"light","brake",-.35,.72,0,115,-.008),
 ("front brake - far",["brakes-P-F"],"light","socket",.34,.72,0,115,.014),
 ("rear brake - near",["brakes-N-R"],"light","fastener",-.26,.70,0,115,-.020),
 ("rear brake - far",["brakes-P-R"],"light","tab",.24,.72,0,115,.023),
 ("sidepod / boards - near",["sidepods-N","boards-N"],"lift","tab",-.34,.79),
 ("sidepod / boards - far",["sidepods-P","boards-P"],"lift","socket",.32,.78,0,115,.014),
 ("engine cover / exhaust",["engine-cover","exhaust"],"heavy","weight",.05,.88),
 ("camera assembly",["cameras"],"light","tab",.05,.55),
 ("mirror - near",["mirrors-N"],"light","tab",-.36,.51),
 ("mirror - far",["mirrors-P"],"light","socket",.36,.51,0,115,.014),
 ("rear wing / endplates",["rear-wing","rear-plates-P","rear-plates-N"],"lift","fastener",.12,.84),
 ("nose / front wing / endplates",["nose","front-wing","front-plates-P","front-plates-N"],"lift","socket",-.12,.86),
 ("rain light",["rain-light"],"light","tab",.1,.55),
 # Recorded low-pitched wheel-tool double-lock pairs. Four real wheel tracks.
 ("rear wheel/hub - near",["rear-wheels-N"],"tool","gun",-.37,.97,0,115,.01),
 ("rear wheel/hub - far",["rear-wheels-P"],"tool","quick",.34,.88,0,115,.025),
 ("front wheel/hub - near",["front-wheels-N"],"tool","quick",-.31,.93,0,115,.01),
 ("front wheel/hub - far",["front-wheels-P"],"tool","gun",.34,.97,0,115,.025),
]
for i,(label,keys,travel,contact,pan,weight,*phase) in enumerate(groups):
    kwargs={}
    if phase:
        kwargs["phase_start"],kwargs["phase_end"]=phase[:2]
        if len(phase)>2:
            kwargs["contact_slip"]=phase[2]
    event(label,keys,travel,contact,pan,weight,variation=i,**kwargs)

# Retracting clamps and rams are separate motion phases in the animation.
# Use actual stored frame ranges to derive pull-back starts/end points.
for i,(label,keys,travel,a,b,pan,weight) in enumerate([
    ("cell carrier withdraws",["rail-cell-core"],"release",16,30,-.13,.76),
    ("power unit carrier withdraws",["rail-v6"],"release",42,54,.10,.88),
    ("gearbox carrier withdraws",["rail-gearbox"],"release",57,69,.12,.84),
    ("cockpit carrier withdraws",["rail-cockpit"],"release",68,79,0,.70),
    ("cover carrier withdraws",["rail-engine-cover"],"release",93,105,.08,.75),
    ("rear wheel rams withdraw",["ram-rear-wheels-N","ram-rear-wheels-P"],"piston",112,125,-.17,.84),
    ("front wheel rams withdraw",["ram-front-wheels-N","ram-front-wheels-P"],"piston",115,127,.14,.84),
    ("support table lowering",["table"],"lift",115,130,0,.86),
]):
    event(label,keys,travel,"release",pan,weight,phase_start=a,phase_end=b,variation=32+i)


# Render each acoustically distinct moving carrier as one linked,
# sustained field recording. The per-role envelope is dominated by the
# fastest currently engaged mechanism; adjacent movements are
# crossfaded over four frames, not rhythmically stopped/started.
for role,groups_in_lane in lanes.items():
    typ,ss,rms,lp,body,pan,rate=lane_specs[role]
    frames=[0.]*150
    allkeys=sorted({k for _,keys,*_ in groups_in_lane for k in keys})
    for _,keys,start,seat,speeds,peak,weight in groups_in_lane:
        for f in range(max(0,start-2),min(150,seat+5)):
            lo=max(0,f-2);hi=min(150,f+3)
            v=sum(speeds[lo:hi])/(hi-lo)
            lead=smooth(start-2,start+3,f)
            tail=1-smooth(seat-1,seat+5,f)
            env=(.32+.68*math.sqrt(min(1,v/peak)))*lead*tail
            frames[f]=max(frames[f],env*min(1,weight))
    first=min(max(0,g[2]-2) for g in groups_in_lane)
    last=min(134,max(g[3]+5 for g in groups_in_lane))
    # Single actual recording across movement range. Fractional frame
    # interpolation and carrier-specific sounds provide gentle overlap.
    start=first/30; dur=(last-first+1)/30
    def role_envelope(t):
        f=min(148,(start+t)*30);i=int(f)
        return frames[i]*(1-(f-i))+frames[i+1]*(f-i)
    mix(role,"travel",allkeys,typ,start,ss,dur,rms,pan,lp,body,.07,.11,
        rate,role_envelope)

# Select a few sustained real tightening actions overlapping the related
# visible neighboring parts. Less chatter than the rejected 15 accents:
# eight contrasting longer strokes carry across adjacent seat phases.
by_name={g["group"]:g for g in spans}
for label,name,source_start,dur,rms,pan,lp in [
    ("survival cell","socket",1.46,.20,.069,.23,2250),
    ("power unit / electric module","ratchet2",2.23,.37,.098,-.30,2050),
    ("gearbox","ratchet2",3.25,.32,.082,.31,2100),
    ("floor","latch",31.55,.19,.072,-.46,1950),
    ("Halo","ratchet2",4.38,.32,.080,.27,2050),
    ("sidepod / boards - near","pneumatic",1.68,.30,.083,-.50,1750),
    ("rear wing / endplates","ratchet2",4.95,.29,.078,.33,2100),
    ("front wheel/hub - far","heavy",.075,.22,.095,-.33,2200),
]:
    group=by_name[label]
    t=group["seatFrame"]/30-.022
    mix(label+" sustained fitting","accent",group["tracks"],name,t,source_start,
        dur,rms,pan,lp,.25,.016,.085,.88,target_frame=group["seatFrame"])



# A group contact remains the primary weighted impact. Distinct secondary
# tracks that actually appear/seat in that group now get their own quiet
# low-mid closure/landing, aligned to that individual track. These are
# deliberately quiet; they are not new or equally loud generic noises.
secondary_contacts={
    "electric-P":("latch",25.70,.115,.041,.24,1750),
    "boards-N":("latch",8.22,.11,.035,-.42,1800),
    "boards-P":("latch",33.88,.11,.035,.42,1800),
    "exhaust":("latch",31.55,.12,.044,.17,1850),
    "rear-plates-P":("latch",47.45,.11,.031,.42,1800),
    "rear-plates-N":("latch",59.26,.11,.031,-.42,1800),
    "front-wing":("hydraulic",4.76,.16,.045,.13,900),
    "front-plates-P":("latch",8.22,.11,.031,.42,1800),
    "front-plates-N":("latch",25.70,.11,.031,-.42,1800),
    "ram-rear-wheels-P":("pneumatic",1.70,.14,.035,.36,1400),
    "ram-front-wheels-P":("pneumatic",2.16,.14,.035,.36,1400),
}
# Each already independent visible suspension and wheel hub gains a
# subdued seat/contact distinct from its existing fastening sound.
seat_details={
    "front-suspension-N":("latch",31.55,.12,.043,-.39,1750),
    "front-suspension-P":("hydraulic",4.76,.15,.044,.39,900),
    "rear-suspension-N":("hydraulic",5.025,.15,.044,-.33,900),
    "rear-suspension-P":("latch",25.70,.12,.043,.33,1750),
    "rear-wheels-N":("latch",47.45,.12,.039,-.41,1750),
    "rear-wheels-P":("latch",59.26,.12,.039,.41,1750),
    "front-wheels-N":("latch",31.55,.12,.039,-.41,1750),
    "front-wheels-P":("latch",33.88,.12,.039,.41,1750),
}
for entry in track_seats:
    key=entry["track"]
    selected=(seat_details if entry["primary"] else secondary_contacts).get(key)
    if selected is None:
        continue
    name,source_start,dur,rms,pan,lp=selected
    f=entry["seatFrame"]
    mix(key+" individual seated detail","track-contact",[key],name,
        f/30-.02,source_start,dur,rms,pan,lp,.26,.007,.05,1.,
        target_frame=f)

# The two new internal illustrative subassembly sequences are the actual
# visible 30 Hz keyframe times supplied with this revision. Their shared
# transport glides and low-level contacts are subordinate to the large
# V6 (f39) and gearbox (f55) joins; not an assertion of real factory order.
internal_groups=[
    ("V6 headers","v6",19,30,"pneumatic",.13,.17,.053,-.31,1700),
    ("V6 cam covers","v6",21,33,"latch",25.70,.14,.059,.26,2000),
    ("V6 fuel injection","v6",24,35,"socket",1.46,.15,.046,-.20,2100),
    ("V6 intake plenum","v6",27,37,"hydraulic",5.025,.19,.065,.03,1000),
    ("V6 coolant hoses","v6",28,38,"pneumatic",1.70,.18,.046,.38,1600),
    ("gearbox input shaft","gearbox",36,48,"latch",31.55,.16,.054,-.25,1950),
    ("gearbox output cluster","gearbox",38,50,"ratchet2",1.23,.23,.055,.26,2050),
    ("gearbox selector / forks","gearbox",41,51,"socket",3.72,.14,.042,-.30,2050),
    ("gearbox rear casing","gearbox",43,53,"hydraulic",4.75,.19,.062,.02,1000),
    ("gearbox output couplings","gearbox",44,54,"socket",6.42,.16,.049,.29,2080),
]
internal_report=[]
for label,outer,a,b,name,source_start,dur,rms,pan,lp in internal_groups:
    # The individually seated pieces share real carrier ambience but
    # retain separate localized small latches, seals, clacks and fittings.
    mix(label+" illustrative internal seat","internal-contact",[outer],name,
        b/30-.022,source_start,dur,rms,pan,lp,.24,.013,.067,.91,target_frame=b)
    internal_report.append({"part":label,"outerTrack":outer,"firstTravelFrame":a,
                            "seatFrame":b,"seatSeconds":round(b/30,4),
                            "illustrative":True})
mix("V6 internal parts shared slider travel","internal-travel",["v6"],"lift",
    19/30,2.13,(38-19)/30+.09,.036,.22,1700,.27,.065,.10,.93)
mix("gearbox internal parts shared shaft travel","internal-travel",["gearbox"],"motor",
    36/30,23.0,(54-36)/30+.09,.033,-.22,1850,.25,.065,.10,.84)

# Alternate historical ignition begins after frame 130, when the car is
# down and the support carrier has withdrawn. Use a fuller, less shrill
# continuous take, with a short controlled decay rather than a hard cut.
if "--assembly-only" not in sys.argv:
    stereo_mix("Finished car engine ignition and controlled rev","reveal","f1catch-new",
           4.34,0,AUDIO_SECONDS-4.34,.214,4400,.39,.012,.27,hp=46)

# Independent assembly and engine buses. Preserve the existing
# engine bus gain (1.024453) and the scene's room/travel level.
# Only the physical seat / fixture / screw foreground receives +2.6dB.
# A linked, fast contact-only peak guard leaves the remaining beds untouched.
BASE_GAIN=.940741
ENGINE_GAIN=1.024453
CONTACT_GAIN=10**(2.6/20)
ceiling=.88
release=1-math.exp(-1/(.034*SR))
contact_gain=CONTACT_GAIN
pcm=array.array("h")
for i in range(N):
    bl=BASE_GAIN*L[i]+ENGINE_GAIN*EL[i]
    br=BASE_GAIN*R[i]+ENGINE_GAIN*ER[i]
    cl=BASE_GAIN*CL[i];cr=BASE_GAIN*CR[i]
    max_gain=CONTACT_GAIN
    for base,c in ((bl,cl),(br,cr)):
        if c>0:
            max_gain=min(max_gain,max(0.,(ceiling-base)/c))
        elif c<0:
            max_gain=min(max_gain,max(0.,(-ceiling-base)/c))
    contact_gain=min(max_gain,contact_gain+(CONTACT_GAIN-contact_gain)*release)
    l=bl+contact_gain*cl;r=br+contact_gain*cr
    env=smooth(0,.008,i/SR)*(1-smooth(AUDIO_SECONDS-.065,AUDIO_SECONDS,i/SR))
    pcm.extend((round(32767*max(-.96,min(.96,l))*env),
                round(32767*max(-.96,min(.96,r))*env)))
with wave.open(str(out),"wb") as f:
    f.setnchannels(2)
    f.setsampwidth(2)
    f.setframerate(SR)
    f.writeframes(pcm.tobytes())
rms=math.sqrt(sum(x*x for x in pcm)/len(pcm))/32767
coverage={k for s in spans for k in s["tracks"]}
comparable=[c for c in cues if "alignedPeakErrorMs" in c and c["kind"]!="track-contact"]
all_aligned=[c for c in cues if "alignedPeakErrorMs" in c]
def error_stats(key,items):
    e=sorted(abs(c[key]) for c in items)
    return {"count":len(e),"meanMs":round(sum(e)/len(e),2),"medianMs":round(e[len(e)//2],2),
            "p95Ms":round(e[min(len(e)-1,math.ceil(.95*len(e))-1)],2),
            "maxMs":round(e[-1],2),
            "withinOneFrame":sum(x<=1000/30 for x in e)}
alignment={"measurement":"First dominant peak of 4ms RMS envelope on rendered filtered individual source; visual target is actual 30Hz near-seat frame. Timing is pre-mix measurement, not claimed perceived audiovisual precision.",
           "priorComparable":error_stats("beforePeakErrorMs",comparable),
           "alignedComparable":error_stats("alignedPeakErrorMs",comparable),
           "alignedAll":error_stats("alignedPeakErrorMs",all_aligned)}
report={"frameRate":30,"seconds":ANIMATION_SECONDS,"audioSeconds":AUDIO_SECONDS,"motionGroups":spans,"individualTrackSeats":track_seats,"illustrativeInternalGroups":internal_report,"alignment":alignment,
        "voices":sorted(cues,key=lambda c:c["start"]),"coveredTracks":sorted(coverage),
        "uncoveredMotionTracks":sorted(set(positions)-coverage),
        "foregroundGainDb":2.6,"screwEdgeEqDb":-4.5,"fastenerTrimDb":-4,"wheelGunTrimDb":-3,"metalSeatBoostDb":metal_boost,"travelPerspective":"Four sustained recorded roles; every group track contributes its actual movement to the corresponding role. Foreground prioritized contacts are physically grouped. No new assembly motion is implied.",
        "scopeNote":"One coordinated acoustic event for parts sharing one motion; cues are educational sound design, not real factory sequence."}
if len(sys.argv)>3 and sys.argv[3]!="--assembly-only":
    Path(sys.argv[3]).write_text(json.dumps(report,indent=2,ensure_ascii=False)+"\n",encoding="utf-8")
print(f"{len(spans)} motion groups, {len(coverage)} covered tracks, {len(cues)} voices, {len(report['uncoveredMotionTracks'])} uncovered; {AUDIO_SECONDS}s stereo RMS {20*math.log10(rms):.1f} dBFS peak {20*math.log10(max(map(abs,pcm))/32767):.1f} dBFS")