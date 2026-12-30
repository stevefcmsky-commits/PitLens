import {sqliteTable,text,integer,primaryKey,index} from 'drizzle-orm/sqlite-core'

export const rooms=sqliteTable('pl_rooms',{
  code:text('code').primaryKey(),
  host:text('host').notNull(),
  driver:text('driver').notNull(),
  engineer:text('engineer').notNull(),
  touched:integer('touched').notNull(),
  state:text('state'),
  direct:integer('direct').notNull().default(0),
},t=>[index('pl_timeout').on(t.touched)])

export const seats=sqliteTable('pl_seats',{
  code:text('code').notNull().references(()=>rooms.code,{onDelete:'cascade'}),
  role:text('role').notNull(),
  client:text('client').notNull(),
  stamp:integer('stamp').notNull(),
  pin:text('pin').notNull(),
  status:text('status').notNull(),
  seq:integer('seq').notNull().default(0),
  ack:integer('ack').notNull().default(0),
  input:text('input'),
  command:text('command'),
},t=>[primaryKey({columns:[t.code,t.role]})])
