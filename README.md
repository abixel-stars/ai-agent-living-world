# Agent Automation Corp, Living World 3D

Dunia 3D sebuah rumah biasa 2 lantai, tempat tinggal dan ruang kerja
Agent Automation Corp: 4 AI agent dan pemiliknya, Abi (Owner), bergerak
mengikuti jadwal visual harian di dalam rumah, naik turun lewat tangga.
Ini adalah **Fase 1** dari spesifikasi MASTER_PROMPT (7 fase). Semua
yang berjalan di sini adalah **simulasi visual**. Tidak ada pekerjaan AI
nyata, tidak ada backend, tidak ada provider model yang terhubung.

## Menjalankan

```bash
npm install
npm run dev      # mode pengembangan, http://localhost:5173
npm run build    # typecheck + build produksi
npm run preview  # sajikan hasil build, http://localhost:4173
```

Membutuhkan Node.js 20+.

Hosting: GitHub Pages di https://abixel-stars.github.io/ai-agent-living-world/
(branch `gh-pages`, dari hasil build).

## Mode demo vs mode live

Aplikasi membuka layar login untuk Abi (pemilik). Karena belum ada backend
yang dikonfigurasi, login live dinonaktifkan dengan penjelasan jujur di
layar, dan tersedia tombol **Masuk Mode Demo**: dunia 3D lengkap, lokal
saja, tanpa akun, tanpa menyimpan data, dengan badge "Demo, bukan live"
di seluruh antarmuka.

Untuk mengaktifkan login live nanti, salin `.env.example` menjadi `.env`
dan isi kredensial proyek Supabase milik Abi:

```bash
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon key>
```

Jangan menulis secret apa pun di dalam kode. Tanpa kedua variabel ini,
aplikasi tetap berjalan penuh dalam mode demo. Kredensial Supabase dan
kunci provider LLM (Fase 3) harus disediakan Abi; tidak ada yang dibuat
atau ditebak di repo ini.

## Yang ada di Fase 1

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
  santai, pulang. Semua label demo jujur: penghitung agent aktif, tugas
  berjalan, dan biaya API menampilkan nilai demo (Rp 0).
- State Zustand yang dibentuk untuk koneksi backend (status agent dan
  event tugas mengikuti pemetaan event spesifikasi bagian 8), siap
  disambung di Fase 3. Tidak ada panggilan backend di Fase 1.
- Menu fase lanjut (Tasks, Teams, Meetings, Build Mode, Analytics)
  tampil sebagai navigasi, tetapi membuka status jujur "hadir di fase
  berikutnya", bukan fungsi palsu.

## Struktur folder

```
src/
  auth/         LoginScreen + scaffold klien Supabase (env only)
  avatars/      Model karakter prosedural + lapisan avatar + animasi
  components/   AppShell, Sidebar, TopBar, RightPanel, BottomToolbar,
                WorldCanvas, ErrorBoundary, panels/
  data/         worldData: definisi agent, owner, jadwal, navigasi, nama
  simulation/   Engine simulasi + driver jam dunia
  state/        Zustand store
  types/        Tipe bersama
  world/        Layout, material, rumah, interior, halaman, kamera,
                pencahayaan
```

Nama dunia dan semua string penamaan terpusat di `src/data/worldData.ts`
(`WORLD_NAME`). Penamaan memakai Agent Automation Corp saja; kata yang
dilarang spesifikasi tidak dipakai di mana pun.

## Backlog (Fase 2-7, belum dibangun)

Fase 2: gedung pendukung, area rekreasi dan apartemen agent, mode
bangun. Fase 3: orkestrasi backend dan eksekusi tugas AI nyata,
integrasi provider model, chat dan pemberian tugas. Fase 4: meeting
multi-agent dan kolaborasi. Fase 5: database Supabase, auth penuh, RLS,
dan persistensi world. Fase 6: build mode lanjutan dan analitik.
Fase 7: polish, performa skala besar, dan rilis. Detail status pengujian
jujur ada di `TEST_REPORT.md`.
