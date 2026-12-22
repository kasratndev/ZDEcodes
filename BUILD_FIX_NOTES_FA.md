# تغییرات ZDE 1.4.3 — Local Modules

## رفع مشکل صحنه سیاه با Live Server
- Import Map اصلی از CDN خارجی jsDelivr به `./vendor/` تغییر کرد.
- ماژول‌های Three.js از `vendor/three/` و BVH از `vendor/three-mesh-bvh/` بارگذاری می‌شوند.
- Import Map در قالب خروجی Web Build نیز به همین مسیرهای محلی تغییر داده شد.
- یک پیام تشخیصی برای خطاهای بارگذاری ماژول‌ها در ادیتور اضافه شد.

## نصب خودکار وابستگی‌های مرورگر
- وابستگی‌های Three.js و three-mesh-bvh به `OnlineServer/package.json` اضافه شدند.
- اسکریپت `prepare-vendor.cjs` در `postinstall` اجرا می‌شود و پس از `npm install` کتابخانه‌ها را در ریشه پروژه و پوشه `vendor/` کپی می‌کند.
- سرور Socket.IO و فایل `server.js` حفظ شده‌اند.

## نکته انتشار
خروجی بازی به پوشه `vendor/` نیاز دارد؛ فایل HTML خروجی باید کنار آن قرار بگیرد یا پوشه `vendor/` نیز همراه سایت منتشر شود. سرور Node.js همچنان سرویس جداگانه‌ای است.
