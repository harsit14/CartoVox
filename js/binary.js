// Common binary primitives for standard PNG, animated PNG and stored ZIP files.
const atlasBinary = (() => {
  const text = value => new TextEncoder().encode(value);
  const table = Uint32Array.from({length:256}, (_, i) => {
    for (let bit=0; bit<8; bit++) i = (i >>> 1) ^ ((i & 1) ? 0xedb88320 : 0);
    return i;
  });
  function crc(...parts) {
    let n = -1;
    for (const bytes of parts) for (const byte of bytes) n = (n >>> 8) ^ table[(n ^ byte) & 255];
    return (n ^ -1) >>> 0;
  }
  const uint = n => Uint8Array.of(n>>>24, n>>>16, n>>>8, n);
  function chunk(name, ...parts) {
    const tag = text(name);
    const size = parts.reduce((sum,p) => sum+p.length,0);
    return new Blob([uint(size),tag,...parts,uint(crc(tag,...parts))]);
  }
  function header(w,h,depth,colour) {
    return [Uint8Array.of(137,80,78,71,13,10,26,10),
      chunk("IHDR",uint(w),uint(h),Uint8Array.of(depth,colour,0,0,0))];
  }
  async function compress(bytes) {
    const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  const png = parts => new Blob([...parts,chunk("IEND")],{type:"image/png"});
  function download(blob,name) {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href),30000);
  }
  return {text,crc,uint,chunk,header,compress,png,download};
})();
