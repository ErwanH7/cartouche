// Lancé à part : liste les cartes graphiques dans l'ordre de Vulkan, celui qu'utilise Azahar. Si un pilote plante, l'appli n'est pas touchée.
const koffi = require("koffi");
const vk = koffi.load("vulkan-1.dll");
const creer = vk.func("int32_t __stdcall vkCreateInstance(void* ci, void* a, _Out_ void** i)");
const lister = vk.func("int32_t __stdcall vkEnumeratePhysicalDevices(void* i, _Inout_ uint32_t* n, void* t)");
const props = vk.func("void __stdcall vkGetPhysicalDeviceProperties(void* c, void* p)");
const ci = Buffer.alloc(64);
ci.writeUInt32LE(1, 0); // VkInstanceCreateInfo vide
const i = [null];
const n = [0];
if (creer(ci, null, i) !== 0) process.exit(1);
lister(i[0], n, null);
const t = Buffer.alloc(8 * n[0]);
lister(i[0], n, t);
const r = [];

for (let k = 0; k < n[0]; k++) {
  const p = Buffer.alloc(1024);
  props(t.readBigUInt64LE(k * 8), p);
  r.push({
    version: p.readUInt32LE(0),
    genre: p.readUInt32LE(16),
    nom: p.toString("utf8", 20, p.indexOf(0, 20)),
  });
}

console.log(JSON.stringify(r));
process.exit(0);
