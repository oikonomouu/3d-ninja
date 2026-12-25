// Price rules, in cents. The pages and the server load this same file, so they always agree.
globalThis.Price = {
  // p: product. s: size, 1 = as listed. mats: price factor per material.
  item(p, s, mat, mats) {
    if (s === 1 && mat === p.mat) return p.price;
    const setup = Math.min(300, p.price);
    const raw = (setup + (p.price - setup) * s ** 2.5) * mats[mat].k / mats[p.mat].k;
    return Math.max(Math.min(490, p.price), Math.round(raw / 100) * 100 - 10);
  },
  // Largest size that fits in one piece.
  maxSize(dim) {
    if (!dim) return 1;
    return Math.max(1, Math.floor(Math.min(300 / Math.min(dim[0], dim[1]), 320 / Math.max(...dim), 2) * 20) / 20);
  },
  minSize: dim => dim ? 0.5 : 1,
  // Unit price of a personalised piece, with the discount for quantity.
  made(kind, style, n, made, tiers) {
    const off = tiers.reduce((o, t) => n >= t.n && t.off > o ? t.off : o, 0);
    return Math.round(made[kind][style] * (100 - off) / 100);
  },
  ship(method, items) {
    return method.free && items >= method.free ? 0 : method.cents;
  }
};
