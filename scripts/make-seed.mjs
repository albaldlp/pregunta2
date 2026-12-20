// Genera private/seed.sql a partir de private/family.json y private/photos/.
// Uso:  npm run seed   -> pega el contenido de private/seed.sql en Supabase (SQL Editor).
import fs from 'node:fs';
const dir = 'private';
const list = JSON.parse(fs.readFileSync(`${dir}/family.json`, 'utf8'));
const q = (s) => s.replace(/'/g, "''");
const rows = list.map((p, i) => {
  const b64 = fs.readFileSync(`${dir}/photos/${p.file}`).toString('base64');
  return `insert into family(id, slug, name, photo) values (${i + 1}, '${q(p.slug)}', '${q(p.name)}', 'data:image/jpeg;base64,${b64}')\n  on conflict (id) do update set slug = excluded.slug, name = excluded.name, photo = excluded.photo;`;
});
fs.writeFileSync(`${dir}/seed.sql`, rows.join('\n') + '\n');
console.log(`OK: ${list.length} familiares -> ${dir}/seed.sql`);
