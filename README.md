# MUSTAKEEM HAIR CUTTING, MASSAGE & BEAUTY PARLOUR

## Kya bana hai
- `public/index.html`: black-gold-cream website. Services, staff, online booking (`/api/booking` se save hoti hai).
- `public/login.html`: owner, admin aur staff ka login.
- `public/admin/dashboard.html`: role ke hisaab se dashboard
  - Owner/Admin: dashboard (customers, bookings, aaj/mahine ki sale, expenses, profit), bookings + billing (cash/UPI, pending), customers (mobile se history), staff (add/edit/delete), services + offers, expenses, daily/weekly/monthly reports.
  - Staff: sirf apni bookings, haircut/massage count, billing aur commission.
- `api/booking.js`: website booking. Owner ko WhatsApp notification jati hai.
- `api/assign.js`: owner/admin booking ko staff ko assign kare. Staff aur owner ko WhatsApp jata hai.
- `api/whatsapp/webhook.js`: WhatsApp Cloud API chatbot (menu, price list, website link, booking). Booking same `bookings` table mein save hoti hai.
- `supabase/schema.sql`: tables + Row Level Security (staff sirf apna data dekh sakta hai).

## WhatsApp QR bot (QR / code se number link)
Salon ka WhatsApp number WhatsApp Web ki tarah link hota hai. Phir bot usi number par jawab deta hai, aur booking/assign ke messages bhi usi number se admin ko jaate hain. Meta Business ya templates ki zaroorat nahi.

**Ye Vercel par nahi chalta.** Iske liye hamesha chalne wala alag server chahiye (Render, Railway ya VPS). Code `wa-bot/` folder mein hai.

1. Ek lamba random secret banayein (32+ akshar). Ye `WA_BOT_TOKEN` hai.
2. `wa-bot` ko deploy karein:
   - **Docker (aasaan):** Render/Railway mein "Dockerfile" chunein, Dockerfile path `wa-bot/Dockerfile`, build context repo ka root. Ek **persistent disk/volume** `/data` par lagayein (warna har redeploy par dobara QR scan karna padega).
   - **Bina Docker:** Node 20+, Build: `cd wa-bot && npm install`, Start: `node wa-bot/server.js`, aur `AUTH_DIR` ko persistent disk par rakhein.
3. Bot server ki env: `WA_BOT_TOKEN`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SITE_URL`, `AUTH_DIR` (dekhein `wa-bot/.env.example`).
4. **Vercel** mein ye 2 env jodein aur redeploy karein: `WA_BOT_URL` (bot server ka https link) aur `WA_BOT_TOKEN` (wahi secret).
5. Dashboard > Settings > "WhatsApp number connect": **QR se connect karein** dabayein aur salon ke phone se WhatsApp > Linked devices > Link a device mein scan karein. Ya number likh kar **Code se connect karein** dabayein aur WhatsApp mein "Link with phone number instead" mein code daalein.
6. "Admin WhatsApp number" mein wo number daalein jise notifications chahiye, phir "Test message bhejein" dabayein.

Dhyan rakhein:
- Ye unofficial tareeka hai. WhatsApp kabhi bhi number ban kar sakta hai. Isliye sirf wahi number use karein jiska ban hona bardasht ho, bulk/promotional message bilkul na bhejein, aur bot sirf customers ke message ka jawab de (aisa hi bana hai).
- Kabhi-kabhi link toot sakta hai. Settings mein status dikhta hai, dobara QR scan kar lein.
- Bot chalte waqt Vercel ka Meta webhook (`/api/whatsapp/webhook`) use nahi hota.
- Agar kabhi official tareeke par wapas jana ho to Vercel se `WA_BOT_URL` hata dein aur Cloud API wali env daalein.

## Dashboard > Settings (naya)
Owner/admin ab ye sab dashboard se badal sakte hain, code ya Vercel mein jaane ki zaroorat nahi:
- Salon ka naam, call/WhatsApp number, address, Google Maps location link, timing, owner ka naam aur photo, logo.
- UPI ID aur payment QR ki photo (website ke neeche aur Bookings mein "UPI QR dikhayein").
- **Admin WhatsApp number**: naya booking / staff assign ke messages is number par aate hain. Kabhi bhi badal sakte hain, "Test message bhejein" se check karein.
- Apna password badalna. Owner naya admin bhi bana sakta hai.
- Services/Staff: ab Edit button se naam, price, category, photo, phone, commission sab badalta hai. Photo seedha phone/computer se upload hoti hai (3MB tak, PNG/JPG/WEBP).
- Staff ka login ab dashboard se banta hai (email + password), password reset bhi wahin se. Pehle wale SQL steps ki zaroorat nahi.
- Website ye sab value Settings se leti hai. Settings khaali ho to `config.js` ki value dikhti hai.
**Ye sab chalane ke liye `supabase/schema.sql` dobara Run karna zaroori hai** (settings table banti hai).

## Is version mein kya theek kiya gaya
- `public/config.js` ka address string toota hua tha (andar naya line) - isse website, login, dashboard sab band the. Theek.
- Staff ka phone/commission ab public nahi hai. Website `staff_public` view se sirf naam, designation, experience, photo leti hai. **Isliye `schema.sql` dobara Run karna zaroori hai** (ab baar-baar chalane par error nahi aata).
- Phone number sab jagah `91XXXXXXXXXX` format mein (pehle walk-in 10 digit mein jaata tha, customer do baar dikhta tha). Purane data ke liye `supabase/fix-phones.sql`.
- WhatsApp notification fail ho to bhi booking save rehti hai aur customer ko error nahi dikhta.
- Spam rokne ke liye: ek number ki max 3 upcoming pending bookings, aur 90 din se aage ki booking nahi.
- Dashboard: mahine ka expense/profit IST mein galat din se shuru hota tha, weekly report ka din, "Done + Bill" mein khaali amount ab service ki price le leta hai, Cash/UPI chunna zaroori.
- Website par Offers dikhte hain; photo na ho to toota image nahi, placeholder dikhta hai.
- `config.js.bak` public folder se hata kar `config.example.js` bana diya. `.gitignore` joda.
- Optional `supabase/seed.sql`: 5 namune services (prices badal lein).

## Abhi kya nahi hai (imandaar)
- WhatsApp Cloud API mein salon number se owner/staff ko *pehla* message tabhi jata hai jab unhone pichhle 24 ghante mein salon number ko message kiya ho. Uske baad approved **template message** chahiye (Meta Business Manager mein banta hai). Isliye notifications kabhi-kabhi nahi pahunchenge jab tak template set na ho.
- Photo upload button nahi hai. Photos ka link (https URL) dena hota hai. Supabase Storage bucket `salon-photos` ban jata hai schema se, upload UI baad mein.
- Staff ko WhatsApp notification sirf tab jati hai jab owner booking ko staff assign kare.
- Ye code abhi kisi live Supabase/Meta/Vercel par test nahi hua hai.

## Setup (simple Hindi)

### 1. Supabase
1. supabase.com par project banayein.
2. SQL Editor mein `supabase/schema.sql` poori paste karke Run karein.
3. Authentication → Users → Add user: owner ka email aur password banayein.
4. SQL Editor mein (USER-ID ki jagah us user ki ID):
   `insert into profiles (id, role, full_name) values ('USER-ID', 'owner', 'Owner ka naam');`
5. Admin ke liye bhi same, role = 'admin'.
6. Staff ke liye: pehle staff row banayein (Dashboard → Staff), phir staff ka auth user banayein, aur:
   `insert into profiles (id, role, full_name) values ('STAFF-USER-ID', 'staff', 'Naam');`
   Staff ki user ID ko Staff form mein "Login user ID" mein daalein.
7. Project Settings → API se Project URL, anon key, aur service_role key copy karein. service_role key sirf Vercel env vars mein jaayegi.

### 2. Config
`public/config.js` mein salon ka naam, phone, WhatsApp number (91 ke saath), address, owner ka naam aur phone, aur Supabase URL + anon key daalein.

### 3. WhatsApp Business Cloud API (Meta)
1. developers.facebook.com par app banayein, WhatsApp product add karein.
2. Salon ka ek business number Cloud API se connect karein.
3. Webhook URL: `https://YOUR-SITE.vercel.app/api/whatsapp/webhook`, Verify token = `WHATSAPP_VERIFY_TOKEN`. Field `messages` subscribe karein.
4. Permanent token → `WHATSAPP_TOKEN`, Phone Number ID → `WHATSAPP_PHONE_NUMBER_ID`, App Secret → `WHATSAPP_APP_SECRET`.

### 4. Vercel
1. Code ko GitHub par push karein.
2. Vercel → Add New Project → repo import. Framework "Other". Output Directory: `public`.
3. Environment Variables mein `.env.example` ki sab values daalein (`SUPABASE_SERVICE_ROLE_KEY` bhi). Values yahan chat ya code mein mat likhein.
4. Deploy karein. Phir WhatsApp webhook URL check karein.

### Test
- Website par booking → Supabase `bookings` table mein row aani chahiye, owner ko WhatsApp aana chahiye.
- Salon number par "menu" bhejein → reply aana chahiye.
- Login karke dashboard khulna chahiye. Staff login par sirf apni bookings dikhni chahiye.
