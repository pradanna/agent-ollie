const DUE_DATE_RE = /(?:deadline|due|tanggal|tgl|besok|lusa|minggu\s*depan)\s*:?\s*([\d\-\/]+|besok|lusa)/i;

function extractDueDate(text) {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const dayAfter = new Date();
  dayAfter.setDate(dayAfter.getDate() + 2);
  const nextWeek = new Date();
  nextWeek.setDate(nextWeek.getDate() + 7);

  const toISO = (d) => d.toISOString().slice(0, 10);

  if (/besok/i.test(text)) return toISO(tomorrow);
  if (/lusa/i.test(text)) return toISO(dayAfter);
  if (/minggu\s*depan/i.test(text)) return toISO(nextWeek);

  const m = text.match(DUE_DATE_RE);
  if (m && m[1] && /^\d/.test(m[1])) {
    const raw = m[1].replace(/\//g, '-');
    const parts = raw.split('-');
    if (parts.length === 1) {
      const day = Number(parts[0]);
      if (day >= 1 && day <= 31) {
        const now = new Date();
        let year = now.getFullYear();
        let month = now.getMonth();
        if (day < now.getDate()) {
          month += 1;
          if (month > 11) {
            month = 0;
            year += 1;
          }
        }
        const monthStr = String(month + 1).padStart(2, '0');
        const dayStr = String(day).padStart(2, '0');
        return `${year}-${monthStr}-${dayStr}`;
      }
    }
    if (parts.length === 2) {
      const year = new Date().getFullYear();
      return `${year}-${parts[1].padStart(2,'0')}-${parts[0].padStart(2,'0')}`;
    }
    if (parts.length === 3) return raw;
  }
  return null;
}

const testCases = [
  "Cetak buku TNI deadline tanggal 23",
  "Rencana meeting tgl 5",
  "Tugas web deadline 2026-07-15",
  "Desain banner lusa",
  "Cetak buku tanpa tanggal"
];

for (const tc of testCases) {
  console.log(`Input: "${tc}" => Output: ${extractDueDate(tc)}`);
}
