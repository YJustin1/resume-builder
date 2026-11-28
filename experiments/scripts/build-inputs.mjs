// E1 inputs: synthetic JSON Resume documents for the rendering spike.
// security: the hand-written oracle file itself (not produced by any assembler).
// overflow: mechanical mapping of overflow.input.json (one experience, ordered bullets).
// extended: security + projects/skills/education, to see what the theme renders and in what order.
// hostile: HTML-like and Markdown-like bullet text.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const FIX = new URL('../../fixtures', import.meta.url).pathname;
const OUT = new URL('../inputs/', import.meta.url);
mkdirSync(OUT, { recursive: true });
const read = (f) => JSON.parse(readFileSync(`${FIX}/${f}`, 'utf8'));
const write = (name, obj) =>
  writeFileSync(new URL(`${name}.json`, OUT), JSON.stringify(obj, null, 2));

const security = read('security.expected.json');
write('security', security);

const ov = read('overflow.input.json');
const r = ov.resumes[0];
const variants = new Map(ov.variants.map((v) => [v.id, v.text]));
const exps = new Map(ov.experiences.map((e) => [e.id, e]));
const overflow = {
  basics: { name: ov.profile.name, email: ov.profile.email },
  work: r.experiences.map((sel) => {
    const { id, ...e } = exps.get(sel.experienceId);
    return { ...e, highlights: sel.bullets.map((b) => variants.get(b.variantId)) };
  }),
};
write('overflow', overflow);

write('extended', {
  ...security,
  projects: [
    { name: 'Synthetic Project Beta', description: 'Project summary text.',
      highlights: ['PROJECT-B-1 second project first bullet.', 'PROJECT-B-2 second project second bullet.'] },
    { name: 'Synthetic Project Alpha',
      highlights: ['PROJECT-A-1 alpha only bullet.'] },
  ],
  skills: [
    { name: 'Zeta Skill', keywords: ['zk1', 'zk2'] },
    { name: 'Alpha Skill' },
  ],
  education: [{ institution: 'Sample University', area: 'Computer Science', studyType: 'BS' }],
});

write('hostile', {
  basics: { name: 'Sample Candidate' },
  work: [{ name: 'Northwind Lab', position: 'Research Intern', highlights: [
    'Reviewed <script>alert(1)</script> tags & input.',
    'Used **double asterisks** and `backticks` literally.',
    'Linked [text](https://example.com) here.',
  ] }],
});
console.log('wrote inputs');
