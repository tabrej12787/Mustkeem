# MUSTAKEEM Salon: website + live line + admin app + WhatsApp bot

## Kya kya hai
- **Website** (`public/index.html`): services, gallery, team, owner, offers, *live line* (kitne log line mein, kitne ho chuke), line mein turant number, custom booking (date/time sirf "Custom" par click karne par poochhi jati hai).
- **Admin app** (`/login`): Dashboard, **Live line** (approve / reject / done + bill), Bookings, Customers, Staff, Services & offers, **Gallery** (baal ke designs ki photos), Expenses, Reports, **Settings** (naam, photos, location, QR, colour theme, chutti/band, password, WhatsApp number).
- **WhatsApp bot**: customers ko price, line ka number, status, custom booking. **Admin number se**: `queue`, `approve 7`, `reject 7`, `done 7 upi 150`, `band aaj chutti hai`, `khula`, `notice ...`.

## Shuru karne ke 4 kaam (sirf ek baar)
1. **Database:** Supabase > SQL Editor > New query > `supabase/setup-all.sql` poori paste karke **Run**. (Dobara Run karne se kuch nahi bigadta.)
2. **Vercel par deploy:** is folder ko GitHub par daal kar Vercel mein import karein, Output Directory `public` (vercel.json mein pehle se set hai). Phir Settings > Environment Variables mein `VERCEL-ENV.txt` ki lines daalein. Sirf 3 khaali jagah bharni hain: `SUPABASE_SERVICE_ROLE_KEY` (Supabase > Project Settings > API > service_role), `SITE_URL` (deploy hone ke baad site ka link), `WA_BOT_URL` (WhatsApp bot chahiye to). Phir **Redeploy**.
3. **Owner account:** `https://aapki-site/setup` kholein, naam/email/password aur `VERCEL-ENV.txt` wala `SETUP_CODE` daalein. Ye page ek baar ke baad band ho jata hai.
4. **Login karke Settings** mein salon ki details, photos, QR, colour theme dekh lein. **Services & offers** mein apni asli prices daalein (database mein sirf namune prices hain).

## WhatsApp (QR se number link)
`wa-bot/` ko 24 ghante chalne wale server (Render / Railway / VPS) par deploy karein, **persistent disk** `/data` ke saath (`wa-bot/Dockerfile` ya `node wa-bot/server.js`). Bot server ki env `wa-bot/bot.env.txt` mein taiyar hai (khaali 3 jagah bharein). Phir Vercel mein `WA_BOT_URL` daal kar redeploy karein. Dashboard > Settings > "WhatsApp number connect" mein **QR scan** karein (ya number se code lein).

- Ye unofficial tareeka hai, WhatsApp number ban kar sakta hai. Sirf customers ke message ka jawab dena aur bulk/promotional message kabhi mat bhejna.
- Admin commands ke liye Settings mein "Admin WhatsApp number" wahi number rakhein jis se aap commands bhejenge (salon number se alag, apna personal number).
- Link toot jaye to Settings mein status dikhta hai, dobara QR scan karein.

## Roz ka kaam
1. Customer website/WhatsApp se line mein number leta hai, use **turant number** milta hai.
2. Aapko WhatsApp par alert aata hai. Dashboard > **Live line** se (ya WhatsApp par `approve 7`) approve karein. Customer ko uska number aur "aapse pehle kitne log" ka message jata hai.
3. Kaam hone par **Done + Bill** (Cash/UPI). Agle 2 customers ko apne aap "ab aapki baari" ka alert jata hai.
4. Chutti ho to Live line ya Settings se **band** lagayein (ya WhatsApp par `band aaj chutti hai`). Website banner, line aur bot sab wahi message dikhate hain. `khula` se wapas.

## Folder
`public/` website + admin | `api/` Vercel functions | `lib/` queue + chatbot logic | `supabase/setup-all.sql` poora database | `wa-bot/` QR WhatsApp server
