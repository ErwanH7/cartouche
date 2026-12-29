const { lz11 } = require("../romfs.cjs");

const f32 = (b, i) => b.readFloatLE(i);

const u32 = (b, i) => b.readUInt32LE(i);

const u16 = (b, i) => b.readUInt16LE(i);

const v3 = (b, i) => [f32(b, i), f32(b, i + 4), f32(b, i + 8)];

const texte = (octets, i, max = 256) => {
  let fin = i;
  while (fin < i + max && octets[fin]) fin++;
  return octets.toString("latin1", i, fin);
};

/** Sous-fichiers d'un paquet (« PC », « PT »…). */
function paquet(octets) {
  const fichiers = [];
  if (!octets || octets.length < 8) return fichiers;
  for (let i = 0; i < u16(octets, 2); i++) {
    const s = octets.subarray(u32(octets, 4 + i * 4), u32(octets, 8 + i * 4));
    fichiers.push(s[0] === 0x11 ? lz11(s) : s);
  }
  return fichiers;
}

module.exports = { f32, u32, u16, v3, texte, paquet };
