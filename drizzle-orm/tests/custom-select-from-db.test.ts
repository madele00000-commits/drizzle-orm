import { expect, test } from 'vitest';

import { customType as mysqlCustomType, int, mysqlTable, serial as mysqlSerial, text as mysqlText } from '~/mysql-core/index.ts';
import { drizzle as mysqlDrizzle } from '~/mysql-proxy/index.ts';
import { customType, integer, pgTable, serial, text } from '~/pg-core/index.ts';
import { drizzle as pgDrizzle } from '~/pg-proxy/index.ts';
import { customType as sqliteCustomType, integer as sqliteInteger, sqliteTable, text as sqliteText } from '~/sqlite-core/index.ts';
import { drizzle as sqliteDrizzle } from '~/sqlite-proxy/index.ts';
import { sql } from '~/sql/sql.ts';

const pgGeom = customType<{ data: string; driverData: string }>({
	dataType() {
		return 'geometry(Point,4326)';
	},
	toDriver: (value) => value,
	fromDriver: (value) => value,
	selectFromDb: (column) => sql`st_astext(${column})`,
});

const pgPlain = customType<{ data: string; driverData: string }>({
	dataType() {
		return 'custom_plain';
	},
});

const pgPlaces = pgTable('places', {
	id: serial('id').primaryKey(),
	name: text('name'),
	geom: pgGeom('geom'),
	plain: pgPlain('plain'),
});

const pgOther = pgTable('other', {
	id: serial('id').primaryKey(),
	placeId: integer('place_id'),
});

const pgDb = pgDrizzle(async () => ({ rows: [] }));

test('pg: selectFromDb wraps custom column in default select', () => {
	const query = pgDb.select().from(pgPlaces).toSQL();
	expect(query.sql).toContain('st_astext("geom") as "geom"');
	expect(query.sql).toContain('"plain"');
	expect(query.sql).not.toContain('st_astext("plain")');
});

test('pg: selectFromDb applies to explicitly selected fields', () => {
	const query = pgDb.select({ geom: pgPlaces.geom, name: pgPlaces.name }).from(pgPlaces).toSQL();
	expect(query.sql).toContain('st_astext("geom") as "geom"');
});

test('pg: selectFromDb uses qualified column in joins', () => {
	const query = pgDb
		.select({ geom: pgPlaces.geom })
		.from(pgPlaces)
		.leftJoin(pgOther, sql`${pgOther.id} = ${pgPlaces.id}`)
		.toSQL();
	expect(query.sql).toContain('st_astext("places"."geom") as "geom"');
});

const myPoint = mysqlCustomType<{ data: string; driverData: string }>({
	dataType() {
		return 'point';
	},
	toDriver: (value) => value,
	fromDriver: (value) => value,
	selectFromDb: (column) => sql`ST_AsText(${column})`,
});

const myPlaces = mysqlTable('places', {
	id: mysqlSerial('id').primaryKey(),
	name: mysqlText('name'),
	geom: myPoint('geom'),
	count: int('count'),
});

const myDb = mysqlDrizzle(async () => ({ rows: [] }));

test('mysql: selectFromDb wraps custom column', () => {
	const query = myDb.select().from(myPlaces).toSQL();
	expect(query.sql).toContain('ST_AsText(`geom`) as `geom`');
});

const liteJson = sqliteCustomType<{ data: string; driverData: string }>({
	dataType() {
		return 'json';
	},
	toDriver: (value) => value,
	fromDriver: (value) => value,
	selectFromDb: (column) => sql`json_extract(${column}, '$.v')`,
});

const liteItems = sqliteTable('items', {
	id: sqliteInteger('id').primaryKey(),
	payload: liteJson('payload'),
	label: sqliteText('label'),
});

const liteDb = sqliteDrizzle(async () => ({ rows: [] }));

test('sqlite: selectFromDb wraps custom column', () => {
	const query = liteDb.select().from(liteItems).toSQL();
	expect(query.sql).toContain(`json_extract("payload", '$.v') as "payload"`);
});
