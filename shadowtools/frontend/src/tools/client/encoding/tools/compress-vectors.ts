/* Golden compressed samples (produced by the real gzip, python zlib / bz2, brotli, lz4, xz --format=lzma and zstd tools). */
export const VEC = {
  text: "Compression makes data smaller. Compression makes data smaller. Compression makes data smaller!\n",
  gzip: "H4sIAAAAAAAC/3POzy0oSi0uzszPU8hNzE4tVkhJLElUKM5NzMlJLdJTcKZIXpELAF4Lv5dgAAAA",
  zlib: "eNpzzs8tKEotLs7Mz1PITcxOLVZISSxJVCjOTczJSS3SU3CmSF6RCwDVeCNv",
  deflate: "c87PLShKLS7OzM9TyE3MTi1WSEksSVQozk3MyUkt0lNwpkhekQsA",
  brotli: "H18AAARqcv5CF0giEQdB/RY45MDheEubx1hb2IlqecUbH9d70haBjv0JkxA=",
  lz4: "BCJNGGRApysAAAD/EUNvbXByZXNzaW9uIG1ha2VzIGRhdGEgc21hbGxlci4gIAAoUGxlciEKAAAAAKFkto8=",
  bzip2: "QlpoOTFBWSZTWZaLsWEAAAjVgAAQYAEIACYv3AAgAEFf6qTI9RoNpCmmRiYmJtakvUJRSNM0drssoYdLqt1k0fJYS0q4Q2cvxdyRThQkJaLsWEA=",
  lzmaAlone: "XQAAgAD//////////wAhm8mnNBpB86ZxU22uhGAQ9yF0ysg+pOvsbeIyFC/yeWOy4ip9A4yFIr/8ybcA",
  lzmaRaw: "ACGbyac0GkHzpnFTba6EYBD3IXTKyD6k6+xt4jIUL/J5Y7LiKn0DjIUiv/zJtwA=",
  zstd: "KLUv/QBYVQEAJAJDb21wcmVzc2lvbiBtYWtlcyBkYXRhIHNtYWxsZXIuICEKAQDYkNQT",
  zstdCheck: "KLUv/QRYVQEAJAJDb21wcmVzc2lvbiBtYWtlcyBkYXRhIHNtYWxsZXIuICEKAQDYkNQTkxAubA==",
  /** Hand-built Snappy framing stream of "hello" (CRC-32C cross-checked with an independent implementation). */
  snappyFramedHello: "/wYAAHNOYVBwWQEJAAC7HxwZaGVsbG8=",
  snappyRawHello: "BRBoZWxsbw==",
} as const;
