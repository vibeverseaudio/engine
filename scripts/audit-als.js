import { readFileSync } from 'fs';
import { gunzipSync } from 'zlib';

const xml = gunzipSync(readFileSync(process.argv[2])).toString('utf8');
const lines = xml.split('\n');

// Find list member elements missing Id
const listContainers = ['Tracks', 'Scenes', 'ClipSlotList', 'Events', 'TimeSignatures', 'Sends', 'WarpMarkers', 'Envelopes'];
let stack = [];

for (let i = 0; i < lines.length; i++) {
  const line = lines[i].trim();

  // Self-closing
  if (line.endsWith('/>')) continue;

  // Closing tag
  const closeMatch = line.match(/^<\/(\w+)>/);
  if (closeMatch) {
    if (stack.length) stack.pop();
    continue;
  }

  // Opening tag
  const openMatch = line.match(/^<(\w+)(.*?)>/);
  if (openMatch) {
    const tag = openMatch[1];
    const attrs = openMatch[2];
    const hasId = attrs.includes(' Id=');
    const parent = stack.length ? stack[stack.length - 1] : '';

    if (listContainers.includes(parent) && !hasId) {
      console.log(`MISSING ID - Line ${i + 1}: <${tag}> in <${parent}>`);
    }

    stack.push(tag);
  }
}

// NextPointeeId vs max Id
const nextPointee = xml.match(/NextPointeeId Value="(\d+)"/);
const ids = [...xml.matchAll(/ Id="(\d+)"/g)].map(m => parseInt(m[1]));
const maxId = Math.max(...ids);
console.log(`\nNextPointeeId: ${nextPointee ? nextPointee[1] : 'not found'}`);
console.log(`Max Id used: ${maxId}`);
if (nextPointee && parseInt(nextPointee[1]) <= maxId) {
  console.log(`WARNING: NextPointeeId (${nextPointee[1]}) should be > max Id (${maxId})`);
}
