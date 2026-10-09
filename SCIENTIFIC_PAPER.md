# Sistem Pengingat Otomatis Berbasis Voice Note WhatsApp Menggunakan OpenAI Whisper dan GPT-4o-mini

**Penulisan Ilmiah (Setara Sarjana Muda)**  
Program Studi Informatika, Fakultas Teknologi Industri  
Universitas Gunadarma, Jakarta, 2026

- **Penulis:** Azra Hudaya (NPM: 50423244)
- **Pembimbing:** Dr. Ari Rosemalatriasari, ST., MMSI.
- **Tanggal Sidang:** 24 Agustus 2026

---

## Abstrak

Penelitian ini berfokus pada permasalahan lupa terhadap tenggat tugas dan jadwal kegiatan yang umum dialami mahasiswa akibat aktivitas yang padat. Penelitian ini merancang dan mengimplementasikan sistem pengingat otomatis berbasis voice note WhatsApp yang mengintegrasikan OpenAI Whisper untuk transkripsi ucapan dan GPT-4o-mini untuk ekstraksi informasi tugas dari teks tidak terstruktur.

Sistem dikembangkan menggunakan metode Prototyping yang terdiri atas tahap Planning, Modeling, Construction, Deployment, dan Communication, dengan bot WhatsApp berbasis `whatsapp-web.js` sebagai antarmuka utama, basis data SQLite untuk penyimpanan, serta `node-schedule` untuk penjadwalan notifikasi bertingkat.

Evaluasi dilakukan terhadap 198 voice note Bahasa Indonesia dari 25 responden menggunakan metrik Word Error Rate (WER) untuk komponen Speech-to-Text serta Precision, Recall, dan F1-Score untuk komponen Natural Language Understanding. Hasil pengujian menunjukkan rata-rata WER sebesar 5,04% dengan 81,8% voice note menghasilkan transkripsi sempurna, rata-rata F1-Score sebesar 40,07%, serta rata-rata waktu pemrosesan total sebesar 3,89 detik per voice note. Pengujian penerimaan pengguna melalui System Usability Scale (SUS) terhadap 15 responden menghasilkan skor rata-rata 75,2 (tingkat usability di atas rata-rata / baik).

**Kata Kunci:** GPT-4o-mini, OpenAI Whisper, pengingat otomatis, voice note WhatsApp, Penulisan Ilmiah Gunadarma.

---

## Abstract

This study addresses the common problem of students forgetting assignment deadlines due to busy schedules. This research designs and implements an automatic reminder system based on WhatsApp voice notes that integrates OpenAI Whisper for speech transcription and GPT-4o-mini for extracting task information from unstructured text.

The system was developed using the Prototyping method, consisting of Planning, Modeling, Construction, Deployment, and Communication stages, with a WhatsApp bot based on `whatsapp-web.js` as the main interface, an SQLite database for storage, and `node-schedule` for tiered notification scheduling.

Evaluation was conducted on 198 Indonesian voice notes from 25 respondents using Word Error Rate (WER) for the Speech-to-Text component and Precision, Recall, and F1-Score for the Natural Language Understanding component. Results show an average WER of 5.04%, with 81.8% of voice notes producing perfect transcription, an average F1-Score of 40.07%, and an average processing time of 3.89 seconds per voice note. User Acceptance Testing via the System Usability Scale (SUS) with 15 respondents yielded an average score of 75.2 (above-average usability).

**Keywords:** automatic reminder, GPT-4o-mini, OpenAI Whisper, WhatsApp voice note, Gunadarma University.

---

## 1. Pendahuluan

### 1.1 Latar Belakang
Manajemen waktu merupakan tantangan besar bagi mahasiswa dengan jadwal perkuliahan, praktikum, dan organisasi yang padat. Aplikasi kalender dan reminder konvensional memerlukan entri data manual yang terstruktur (membuka aplikasi terpisah, mengetik judul, memilih tanggal dan jam). Friksi input manual ini sering menyebabkan mahasiswa menunda pembuatan pengingat.

Voice note pada aplikasi pesan instan WhatsApp menawarkan metode input yang jauh lebih cepat dan alami. Namun, pesan suara bersifat tidak terstruktur. Diperlukan sistem cerdas yang mampu mengonversi ucapan informal berbahasa Indonesia menjadi data tugas terstruktur dan menjadwalkan notifikasi otomatis.

### 1.2 Tujuan Penelitian
1. Merancang dan membangun bot WhatsApp yang dapat menerima voice note, mentranskripsikannya ke teks, mengekstrak informasi tugas serta batas waktu, dan menjadwalkan reminder secara otomatis.
2. Mengukur kinerja transkripsi OpenAI Whisper API pada rekaman suara informal Bahasa Indonesia menggunakan Word Error Rate (WER).
3. Mengukur akurasi ekstraksi informasi tugas dan waktu menggunakan GPT-4o-mini dengan metrik Precision, Recall, dan F1-Score.
4. Menganalisis latensi sistem dan usability antarmuka melalui System Usability Scale (SUS).

---

## 2. Arsitektur dan Metodologi

Sistem dikembangkan menggunakan metode **Prototyping** (Planning, Modeling, Construction, Deployment, Communication).

### Alur Kerja Sistem
1. **User Input:** Pengguna mengirimkan voice note (format OGG/Opus) atau pesan teks ke nomor WhatsApp bot.
2. **Audio Conversion:** Modul `fluent-ffmpeg` mengonversi OGG ke format WAV (16 kHz, mono).
3. **Speech-to-Text:** Audio dikirim ke OpenAI Whisper API (`whisper-1`) dengan prompt panduan Bahasa Indonesia.
4. **Natural Language Understanding:** Transkrip teks diproses oleh GPT-4o-mini dengan structured system prompt untuk menghasilkan payload JSON berisi `title`, `deadline_ms`, dan `relative_time_hint`.
5. **Interactive Confirmation:** Bot mengirimkan WhatsApp Poll (Pilihan: Simpan, Edit, Batal) untuk verifikasi pengguna sebelum reminder dijadwalkan.
6. **Scheduling & Alerting:** Jika disetujui, modul `node-schedule` mendaftarkan cron jobs bertingkat (H-1 hari, H-1 jam, dan saat tenggat waktu tiba).
7. **Persistence:** Data pengguna, status registrasi, tugas, dan jadwal disimpan di SQLite menggunakan library `better-sqlite3`.

---

## 3. Hasil Pengujian dan Evaluasi

Evaluasi empiris dilakukan terhadap **198 voice note Bahasa Indonesia** yang dikumpulkan dari **25 responden mahasiswa**.

### 3.1 Evaluasi Speech-to-Text (OpenAI Whisper)
Pengujian akurasi transkripsi menggunakan metrik Word Error Rate (WER):

| Metrik | Nilai |
| --- | --- |
| Rata-rata WER | 5,04% |
| Median WER | 0,00% |
| Standar Deviasi | 14,31% |
| WER Minimum | 0,00% |
| WER Maksimum | 100,00% |
| Transkripsi Sempurna (WER = 0%) | 81,8% (162 dari 198 VN) |

Distribusi kesalahan condong ke nol (right-skewed). Sebagian besar rekaman suara ditranskripsikan tanpa kesalahan sama sekali. Kesalahan terbesar muncul pada rekaman dengan gangguan kebisingan latar belakang (noise) dan pengucapan singkatan atau istilah slang yang tidak lazim.

### 3.2 Evaluasi Natural Language Understanding (GPT-4o-mini)
Ekstraksi informasi dievaluasi terhadap ground truth dengan kriteria token matching title (threshold 40%), exact match date, dan toleransi waktu 60 menit:

| Metrik | Nilai |
| --- | --- |
| Rata-rata F1-Score | 40,07% |
| Standar Deviasi | 48,77% |
| Voice Note F1 Sempurna (= 1.0) | 39,4% (78 dari 198 VN) |
| Voice Note F1 Parsial (> 0 dan < 1) | 1,0% (2 dari 198 VN) |
| Voice Note F1 Nol (= 0) | 59,6% (118 dari 198 VN) |

Tantangan utama pada tahap NLU adalah ambiguitas waktu relatif pada bahasa percakapan informal (misalnya ungkapan "nanti sore", "kelar kelas", atau "minggu depan"), serta multi-task dalam satu voice note.

### 3.3 Latensi Sistem
Rata-rata waktu pemrosesan dari penerimaan pesan suara hingga balasan konfirmasi:

| Komponen | Rata-rata Durasi |
| --- | --- |
| Speech-to-Text (Whisper API) | 1.640 ms (1,64 detik) |
| NLU Extraction (GPT-4o-mini) | 1.601 ms (1,60 detik) |
| Network & Audio Conversion Overhead | 644 ms (0,64 detik) |
| **Total Response Time** | **3.885 ms (3,89 detik)** |

Sistem memberikan respons di bawah 4 detik, yang memadai untuk penggunaan percakapan di aplikasi pesan instan.

### 3.4 User Acceptance Testing (UAT)
Kuesioner System Usability Scale (SUS) diberikan kepada 15 responden:
- **Rata-rata Skor SUS:** 75,2
- **Standar Deviasi:** 4,33
- **Rentang Skor:** 67,5 hingga 82,5
- **Responden dengan skor > 68 (di atas rata-rata):** 93,3% (14 dari 15 responden)

Skor 75,2 menempatkan prototipe ini pada kategori **Grade B (Good)**, membuktikan bahwa antarmuka interaktif berbasis WhatsApp Poll mudah dipahami dan nyaman digunakan.

---

## 4. Kesimpulan dan Saran

### Kesimpulan
1. Prototipe sistem pengingat otomatis berbasis voice note WhatsApp berhasil dibangun dengan mengintegrasikan OpenAI Whisper API, GPT-4o-mini, `whatsapp-web.js`, SQLite, dan `node-schedule`.
2. Model OpenAI Whisper terbukti efektif untuk transkripsi voice note Bahasa Indonesia dengan rata-rata WER 5,04% dan 81,8% transkripsi sempurna.
3. GPT-4o-mini mampu mengekstrak tugas dan waktu dengan rata-rata F1-Score 40,07% dan total waktu pemrosesan rata-rata 3,89 detik.
4. Skor SUS sebesar 75,2 mengonfirmasi penerimaan positif dari pengguna terhadap alur interaksi bot.

### Saran Pengembangan Lanjutan
1. Menambahkan penanganan ambiguitas waktu secara interaktif (bot menanyakan konfirmasi jam jika waktu yang disebutkan ambigu alih-alih menebak).
2. Mendukung pemisahan multi-task yang lebih kompleks ketika pengguna menyebutkan lebih dari dua tugas dalam satu rekaman.
3. Menguji arsitektur hybrid dengan model ASR lokal (seperti Whisper on-premise) untuk mengurangi ketergantungan pada koneksi API eksternal.
