# AGENTS.md — Pedoman Arsitektur & Konvensi Repo TAKAR

Dokumen ini menjadi pegangan wajib untuk setiap sesi pengembangan aplikasi **TAKAR (Kalibrasi Makro & Protein Makanan Lokal)**.

---

## 1. Prinsip Arsitektur Utama

1. **NO AI MATH (Aturan Mutlak)**
   - Gemini Vision API (`src/lib/gemini-vision.ts`) **HANYA** boleh mengekstrak struktur fisik makanan: `raw_name`, `matched_category`, `cooking_method`, `estimated_grams`, `portion_unit_type`, `estimated_unit_qty`, `confidence`, dan `reference_object_found`.
   - Kontrak output AI wajib divalidasi dengan `VisionOutputSchema` (`src/schemas/vision-output.schema.ts`) menggunakan Zod.
   - **DILARANG** meminta atau menerima angka kalori/makronutrisi dari LLM.
   - Seluruh perhitungan kalori, protein, karbohidrat, lemak, dan *hidden oil/sauce calories* wajib dihitung secara deterministik oleh `src/lib/nutrition-engine.ts` menggunakan referensi `tkpi_foods` + `cooking_modifiers`.

2. **Instant Client-Side Recalculation (< 16ms)**
   - Saat pengguna menekan chip koreksi porsi lokal (`centong`, `potong`, `sdm`, `butir`, `mangkuk`) atau mengganti metode masak di `/scan/review`, kalkulasi ulang berjalan sinkron di sisi klien via `useMealCalculator` menggunakan `nutrition-engine.ts` tanpa memanggil ulang API Vision.

3. **Strict Auth Gate & Per-User Isolation (`user_id`)**
   - Seluruh halaman utama wajib terautentikasi via `AuthProvider` (`persistSession: true`, `autoRefreshToken: true`).
   - Seluruh pembacaan dan penyimpanan `meal_logs`, `user_targets`, dan `user_profiles` selalu terikat dengan `user_id` pengguna yang sedang login.

---

## 2. Design System: Modern Playful Bento Grid (Light & Dark Mode)

- **Light & Dark Theme:** Mendukung Light Mode (`#FFFFFF`) dan Dark Mode (`#0B0B0F`) via `ThemeProvider` (`darkMode: "class"`).
- **Pastel-Vibrant Bento Palette:**
  - Lavender Hero: `#B8A4FF`
  - Warm Yellow Tall Card: `#FFC145`
  - Sky Blue Card: `#93C5FD`
  - Soft Pink Card: `#FF85B3`
  - Teks di atas kartu warna wajib berkontras tinggi (`#111111`).
- **Navigasi & Interaksi:**
  - *Horizontal Date/Filter Strip* (`Sun`–`Sat`) dengan state aktif berkontras terbalik (`#111111` di Light Mode, `#FFFFFF` di Dark Mode).
  - *Floating Pill Bottom Navigation* (`rounded-full`) di bagian bawah dengan kontras terbalik dari latar utama.
  - Transisi mikro `hover:scale-102`, `rounded-3xl`, bayangan lembut, dan *spacing* lega.
- **Tipografi & Ikon:** `Plus Jakarta Sans` bold ber-tracking rapat untuk heading, `JetBrains Mono` (`tabular-nums`) untuk metrik angka, serta ikon `lucide-react`.

---

## 3. Jebakan Teknis (Technical Gotchas)

- **Self-Hosted Fonts (`@fontsource-variable`)**: Gunakan `@fontsource-variable/plus-jakarta-sans` dan `@fontsource-variable/jetbrains-mono` agar `npm run build` bebas ketergantungan jaringan eksternal.
- **Next.js 15 Dynamic Route Params**: Pada Next.js 15 App Router, argumen `context.params` di Route Handler bertipe `Promise<{ id: string }>` dan wajib di-`await`.
- **Akurasi Pembulatan Nutrisi**: Bulatkan hasil kalkulasi ke 1 desimal untuk makronutrisi (`protein_g`, `carbs_g`, `fat_g`) dan bilangan bulat untuk kilokalori (`kcal`, `hidden_kcal`).
