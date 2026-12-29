// node build_godot_art.js : copies the web client's card suits and slot symbols into the Godot add-on, so both look alike
const fs = require('fs'), html = fs.readFileSync(__dirname + '/public/index.html', 'utf8');
let out = '# Generated from the web client by build_godot_art.js\nextends RefCounted\n\nconst SVG := {\n';
for (const [, id, box, body] of html.matchAll(/<symbol id="(\w+)" viewBox="([^"]+)">(.*?)<\/symbol>/g)) {
  const size = box.split(' ')[2], clean = body.replace(/<text.*?<\/text>/g, '');
  if (/'/.test(clean)) throw new Error('quote in ' + id);
  out += `\t"${id}": '<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${box}"${id.length === 1 ? ' fill="#fff"' : ''}>${clean}</svg>',\n`;
}
fs.writeFileSync(__dirname + '/godot/addons/saguaro_casino/art.gd', out + '}\n');
