# Mo Salah AI

شات ذكاء اصطناعي + لوحة أدمن + داشبورد مستخدمين. بدون أي مكتبات (Node 18+ فقط).

## التشغيل
1. انسخ `.env.example` إلى `.env` واكتب فيه مفتاح `GROQ_API_KEY أو GEMINI_API_KEY أو ANTHROPIC_API_KEY` وباسورد الأدمن `ADMIN_PASSWORD`.
2. شغّل: `node server.js`
3. الشات: http://localhost:3000  — لوحة الأدمن: http://localhost:3000/admin

## النشر أونلاين
ارفع المجلد على Render / Railway / VPS، واضبط المتغيرات الثلاثة، وأمر التشغيل `node server.js`.
ملاحظة: البيانات في `data.json`، فاستخدم Disk/Volume دائم على الاستضافة عشان ما تضيعش.
