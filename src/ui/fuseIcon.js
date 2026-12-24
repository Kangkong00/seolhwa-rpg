// 합친 무예 아이콘: 두 재료 아이콘을 비스듬히 반씩 잘라 붙이고 옥빛 테두리(3차는 금빛) — docs/spec/fusion_design.md 1-4
const load = (src) => new Promise((done) => {
  if (!src) return done(null);
  const i = new Image();
  i.onload = () => done(i);
  i.onerror = () => done(null);
  i.src = src;
});

export async function fuseIcon(a, b, gold, size = 128) {
  const [ia, ib] = await Promise.all([load(a && a.image), load(b && b.image)]);
  if (!ia && !ib) return null;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const x = c.getContext('2d');
  const half = (img, pts) => {
    if (!img) return;
    x.save();
    x.beginPath();
    pts.forEach(([px, py], i) => (i ? x.lineTo(px * size, py * size) : x.moveTo(px * size, py * size)));
    x.clip();
    x.drawImage(img, 0, 0, size, size);
    x.restore();
  };
  half(ia, ib ? [[0, 0], [1, 0], [0, 1]] : [[0, 0], [1, 0], [1, 1], [0, 1]]);
  half(ib, ia ? [[1, 0], [1, 1], [0, 1]] : [[0, 0], [1, 0], [1, 1], [0, 1]]);
  const col = gold ? '#ffd24a' : '#5fe0c8';
  x.strokeStyle = col;
  if (ia && ib) {
    x.lineWidth = 3;
    x.beginPath();
    x.moveTo(size, 0);
    x.lineTo(0, size);
    x.stroke();
  }
  x.lineWidth = 9;
  x.strokeRect(4.5, 4.5, size - 9, size - 9);
  return c.toDataURL();
}
