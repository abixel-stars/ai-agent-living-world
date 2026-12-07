# Agent Automation Corp, Living World 3D

Dunia 3D sebuah rumah biasa 2 lantai, tempat tinggal dan ruang kerja
Agent Automation Corp: 4 AI agent dan pemiliknya, Abi (Owner), bergerak
mengikuti jadwal visual harian di dalam rumah, naik turun lewat tangga.
Spesifikasi: MASTER_PROMPT (23 bagian, 7 fase). Fase 1, 3, 4, dan 6 sudah
dibangun. Semua yang berjalan tanpa backend dan kunci model adalah
**simulasi yang diberi label jujur**. Tidak ada pekerjaan AI nyata yang
disamarkan sebagai simulasi, dan tidak ada kunci apa pun di repo ini.

Hosting: GitHub Pages di https://abixel-stars.github.io/ai-agent-living-world/
(branch `gh-pages`, dari hasil build; sumber di branch utama).

## Mode demo vs mode live

Aplikasi membuka layar login untuk Abi (pemilik). Karena belum ada backend
yang dikonfigurasi, login live dinonaktifkan dengan penjelasan jujur di
layar, dan tersedia tombol **Masuk Mode Demo**: dunia 3D lengkap, lokal
saja, tanpa akun, tanpa menyimpan data, dengan badge "Demo, bukan live"
di seluruh antarmuka.

## Fase 1: dunia dan simulasi visual

- Dunia 3D: rumah biasa 2 lantai di atas lahan berpagar, jalan di depan,
  jalan setapak, teras, halaman dengan pohon, semak, lampu, bangku, dan
  satu mobil. Papan nama kecil Agent Automation Corp menempel di pagar
  depan, menghadap jalan.
- Lantai 1: teras, ruang tamu (sofa, meja kopi, konsol TV), ruang kerja
  bersama (4 meja agent), dapur dan ruang makan (meja makan, deretan
  meja dapur, kulkas), kamar mandi, dan tangga naik ke lantai 2.
- Lantai 2: ruang kerja Owner (meja Abi), kamar tidur (ranjang, lemari,
  nakas), ruang santai (sofa, meja kopi, konsol TV) dan balkon berpagar,
  kamar mandi, dan pagar pengaman di sekeliling lubang tangga.
- Kamera: tampilan isometrik 3/4 bawaan, orbit bebas (drag), zoom
  (wheel), mode Atas, mode Fokus, dan Follow untuk mengikuti satu
  karakter. Klik rumah membuka panel rumah. Tombol sembunyikan atap dan
  pemilih lantai (memilih lantai 2 menampilkan hanya interior lantai
  itu di permukaan tanah, tanpa atap di atasnya, untuk tampilan
  dollhouse). Karakter naik turun tangga antar lantai mengikuti
  jadwalnya; tidak ada lift.
- 5 karakter geometri prosedural (bukan gambar 2D, tanpa unduhan model
  eksternal): 4 AI agent dengan tampilan dan warna berbeda-beda (Bimo
  Programmer, Rizky Planner, Ayu Audit, Fajar Eksekutor), ditambah
  **Abi (Owner)**, karakter ke-5 yang berbeda secara visual (aksen
  krem dan oranye, pin emas, label dan badge OWNER) dan bukan AI agent.
  Panel Abi menampilkan jadwalnya, kontrol Follow, fokus ruang kerja
  Owner, dan **Gerakkan Abi**: saat aktif, klik lantai atau halaman
  untuk mengarahkan Abi ke titik itu. Titik yang terhalang ditolak
  dengan pesan di ticker.
- Animasi state machine: idle, berjalan, duduk, mengetik, berpikir,
  berbicara, dengan transisi natural. Steering waypoint di seluruh rumah
  dan halaman, dengan collision sederhana yang nyata (karakter tidak
  menembus dinding, meja, atau satu sama lain) dan tinggi yang
  mengikuti anak tangga saat naik turun.
- Jam dunia virtual (terpisah dari jam nyata) dan pencahayaan siang
  dengan bayangan lembut yang berubah mengikuti fase hari.
- Simulasi jadwal harian yang terlihat: tiba di rumah, bekerja di meja,
  ngobrol di ruang tamu, istirahat di dapur atau balkon, santai di ruang
  santai, pulang.

## Fase 3: orkestrasi tugas, eksekusi AI, chat

- Layanan orkestrasi di `server/` (Node/TypeScript, tanpa framework):
  API tugas (buat, daftar, jalankan, jeda, lanjutkan, batalkan, ulangi,
  setujui), penetapan agen, status, percobaan ulang, dan batas waktu;
  API chat; API rapat; API tata letak; API analitik; dan aliran event
  SSE. Detail kontrak ada di `server/README.md`.
- Adaptor klien di `src/backend/`: bila `VITE_API_BASE_URL` diatur dan
  layanan terjangkau, aplikasi memakai layanan itu (SSE, dengan polling
  sebagai cadangan). Bila tidak, antarmuka yang sama berjalan di atas
  simulasi lokal yang jujur: setiap tugas, balasan chat, dan giliran
  rapat berlabel **Simulasi** di panel, dan agen yang mengerjakan tugas
  berjalan ke mejanya di dunia 3D (pemetaan event spesifikasi bagian 8).
- Adaptor provider LLM di layanan: antarmuka `LLMProvider` (chat dan
  penyelesaian), implementasi OpenAI, Gemini, dan Anthropic yang
  kompatibel, dipilih lewat variabel environment. Tanpa kunci, layanan
  menjawab dengan balasan simulasi berlabel dan tidak pernah mengaku
  memakai model.
- Panel Tugas: buat tugas (agen, prioritas, persetujuan), jalankan,
  jeda, lanjutkan, batalkan, ulangi, setujui hasil; riwayat event,
  biaya, token, dan durasi per tugas. Tugas yang meminta persetujuan
  berhenti sebelum selesai sampai disetujui. Panel Tim: chat per agen
  dan tombol Beri Tugas. Panel agen: ringkasan tugas nyata agen itu dan
  status model.

## Fase 4: rapat multi-agent

- Rapat dijadwalkan dari panel Rapat: topik, ruangan (Ruang Tamu atau
  Ruang Santai), undangan, durasi. Saat rapat dimulai, agen undangan
  berkumpul di lingkaran rapat ruangan itu di dunia 3D dan kamera dapat
  difokuskan ke ruangan (tombol Lihat di 3D).
- Diskusi bergiliran lewat adaptor LLM bila terkonfigurasi, atau
  giliran simulasi berlabel bila tidak. Keputusan dan tindak lanjut
  tercatat di panel dan di log aktivitas; tindak lanjut dapat dijadikan
  tugas Fase 3 dengan satu tombol.

## Fase 6: mode bangun lanjutan dan analitik

- Mode bangun: tambah, pindahkan (klik lantai), putar 90 derajat, dan
  hapus furnitur/properti (kursi, meja, sofa, tanaman, lampu lantai,
  rak, karpet, layar) dari dalam aplikasi. Pratinjau hantu menunjukkan
  posisi dan apakah penempatan valid (hijau/merah).
- Penempatan dijaga: di dalam batas rumah, tidak menabrak furnitur atau
  dinding, tidak menutup celah pintu dan jalur tangga, dan uji jangkauan
  graf waypoint dijalankan ulang setiap edit (penempatan yang memutus
  jalur ditolak). Urungkan/ulangi tersedia.
- Tata letak tersimpan lokal di perangkat (localStorage) dengan catatan
  jujur di panel; bila layanan terkonfigurasi, dapat dikirim ke layanan
  dan dimuat dari sana. Export/import JSON tersedia; import yang gagal
  validasi tidak diterapkan sama sekali.
- Panel Analitik: angka nyata dari keadaan aplikasi (tugas selesai dan
  gagal, rapat, pesan chat, biaya, token), batang per agen, distribusi
  status, menit kerja dari catatan layanan, dan menit aktivitas visual
  sesi ini. Grafik memakai div/SVG ringan, tanpa dependensi baru.

## Kontrak environment

Semua nilai kosong sampai Abi mengisinya. Nama variabel saja yang
tercatat di sini; tidak ada nilai kredensial di repo, dokumen, atau
hasil build.

| Variabel | Dipakai oleh | Arti |
|---|---|---|
| `VITE_SUPABASE_URL` | Aplikasi (login live, Fase 5) | URL proyek Supabase |
| `VITE_SUPABASE_ANON_KEY` | Aplikasi (login live, Fase 5) | Kunci anon Supabase |
| `VITE_API_BASE_URL` | Aplikasi | Alamat dasar layanan `server/` |
| `VITE_API_KEY` | Aplikasi | Kunci API layanan (opsional, bila layanan mengaturnya) |
| `LLM_PROVIDER` | Layanan `server/` | `openai`, `gemini`, atau `anthropic` |
| `LLM_API_KEY` | Layanan `server/` | Kunci provider (hanya di environment layanan) |
| `LLM_MODEL` | Layanan `server/` | Nama model (opsional) |
| `API_KEY` | Layanan `server/` | Kunci yang wajib dikirim klien (opsional) |
| `PORT` | Layanan `server/` | Port layanan (bawaan 8787) |
| `LLM_TIMEOUT_MS` | Layanan `server/` | Batas waktu panggilan model (bawaan 30000) |
| `TASK_TIMEOUT_MS` | Layanan `server/` | Batas waktu eksekusi tugas (bawaan 300000) |
| `TOOL_TIMEOUT_MS` | Layanan `server/` | Batas waktu tool (bawaan 10000) |
| `DATA_FILE` | Layanan `server/` | Lokasi file persistensi JSON (di luar repo) |

Salin `.env.example` menjadi `.env` untuk pengembangan dan isi hanya
yang diperlukan. Jangan pernah commit file `.env`.

## Untuk pengembang

```bash
npm install
npm run dev      # mode pengembangan, http://localhost:5173
npm run build    # typecheck + build produksi
npm run preview  # sajikan hasil build, http://localhost:4173
```

Membutuhkan Node.js 20+.

Menjalankan layanan orkestrasi untuk pengembangan (bukan bagian dari
situs statis; situs di GitHub Pages tidak dapat menjalankan backend):

```bash
cd server
npm install
npm run build
npm start
```

Lalu atur `VITE_API_BASE_URL=http://localhost:8787` di `.env` aplikasi
dan jalankan ulang `npm run dev`. Detail endpoint, autentikasi, dan
perilaku simulasi ada di `server/README.md`.

## Struktur folder

```
src/
  auth/         LoginScreen + scaffold klien Supabase (env only)
  avatars/      Model karakter prosedural + lapisan avatar + animasi
  backend/      Adaptor Fase 3/4/6: protokol, konfigurasi, simulasi
                lokal, klien API, orchestrator, store kerja
  components/   AppShell, Sidebar, TopBar, RightPanel, BottomToolbar,
                WorldCanvas, ErrorBoundary, panels/, work/
  data/         worldData: definisi agent, owner, jadwal, navigasi, nama
  simulation/   Engine simulasi + driver jam dunia
  state/        Zustand store
  types/        Tipe bersama
  world/        Layout, katalog properti, validasi tata letak, material,
                rumah, interior, halaman, kamera, pencahayaan, properti
                kustom
server/         Layanan orkestrasi Fase 3/4 (Node/TypeScript, tanpa
                framework): API tugas/chat/rapat/tata letak/analitik,
                adaptor LLM, SSE
```

Nama dunia dan semua string penamaan terpusat di `src/data/worldData.ts`
(`WORLD_NAME`). Penamaan memakai Agent Automation Corp saja; kata yang
dilarang spesifikasi tidak dipakai di mana pun.

## Backlog (Fase 2, 5, 7, belum dibangun)

Fase 2: gedung pendukung, area rekreasi dan apartemen agent (ditahan
oleh pivot ke rumah biasa; diputuskan ulang oleh pemilik bila
dibutuhkan). Fase 5: database Supabase, auth penuh, RLS, dan persistensi
world. Fase 7: polish, performa skala besar, dan rilis. Detail status
pengujian jujur ada di `TEST_REPORT.md`.
