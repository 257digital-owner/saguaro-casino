// Run by .github/workflows/approve.yml when the owner labels a submission. Copies the game into games.json
// as it reads at that moment, so editing the submission later changes nothing.
const fs = require('fs'), path = require('path'), { gameUrl, lineup, MACHINES } = require('../public/engine.js');

function read(body) { // the "### Heading\n\nanswer" blocks a GitHub issue form writes
  const out = {};
  for (const block of String(body || '').replace(/\r/g, '').split(/^### /m).slice(1)) { const [head, ...rest] = block.split('\n'); out[head.trim().toLowerCase()] = rest.join(' ').trim(); }
  return { title: out['game name'], by: out['your name'], url: out['game link'] };
}
function apply(list, issue, label) {
  const rest = list.filter((g) => g.issue !== issue.number);
  if (label === 'removed') return rest;
  const g = read(issue.body), url = gameUrl(g.url);
  if (!url) throw new Error('The game link must be a full https:// address.');
  if (lineup(rest).some((x) => x && x.url === url)) throw new Error('Not added. That game is already on a machine.');
  const games = lineup([...rest, g]);
  const added = games.find((x) => x && x.url === url && x.by !== undefined);
  if (!added) throw new Error('Not added. Check the name, and that not all ' + (MACHINES - 2) + ' open machines are full.');
  return [...rest, { issue: issue.number, title: added.title, by: added.by, url }];
}
module.exports = { read, apply };

if (require.main === module) {
  const file = path.join(__dirname, '..', 'games.json'), { issue, label } = JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));
  fs.writeFileSync(file, JSON.stringify(apply(JSON.parse(fs.readFileSync(file, 'utf8')), issue, label.name), null, 2) + '\n');
}
