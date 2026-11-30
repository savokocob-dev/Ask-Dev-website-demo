# DevPulse — แบบสำรวจ AI กับงานสาย IT

แบบสอบถามสำหรับคนทำงานสาย IT ว่า AI ที่เขียนโค้ดได้ส่งผลกับงานอย่างไร พร้อมหน้าแอดมินดูผล

## เริ่มใช้งาน

ต้องใช้ Node.js 22.5 ขึ้นไป ไม่ต้อง `npm install`

```
npm start
```

- แบบสอบถาม http://localhost:5510/
- แอดมิน http://localhost:5510/admin

ครั้งแรกที่รัน ถ้ายังไม่มีรหัสผ่าน เซิร์ฟเวอร์จะสุ่มรหัสผ่านแอดมินให้ แล้วบันทึกไว้ในไฟล์ `.env` (`ADMIN_PASSWORD`) จะเปลี่ยนรหัสก็แก้ไฟล์นั้นแล้วรันใหม่ ดูตัวอย่างค่าที่ตั้งได้ใน `.env.example`

## โครงสร้าง

| ไฟล์ | หน้าที่ |
| --- | --- |
| `server.js` | HTTP server, API, เก็บข้อมูลด้วย SQLite (`node:sqlite`) |
| `data/survey.db` | ฐานข้อมูล สร้างอัตโนมัติ |
| `public/index.html`, `script.js` | หน้าแบบสอบถาม |
| `public/admin.html`, `admin.js` | หน้าแอดมิน |
| `public/questions.js` | ชุดคำถาม ใช้ร่วมกันทั้งสองหน้า |
| `public/style.css` | ธีม |

## API

| Method | Path | สิทธิ์ |
| --- | --- | --- |
| POST | `/api/responses` | ทุกคน ส่งคำตอบ (จำกัด 20 ครั้ง / 10 นาที ต่อ IP) |
| POST | `/api/admin/login` | รับรหัสผ่าน ได้ cookie อายุ 8 ชั่วโมง |
| POST | `/api/admin/logout` | |
| GET | `/api/admin/responses` | แอดมิน คำตอบทั้งหมด |
| DELETE | `/api/admin/responses/:id` | แอดมิน ลบคำตอบ |
| GET | `/api/admin/export.csv`, `/api/admin/export.json` | แอดมิน ส่งออกข้อมูล |

## นำขึ้นใช้งานจริง

ตั้ง `HOST=0.0.0.0` และรันหลัง reverse proxy ที่มี HTTPS เช่น Caddy หรือ Nginx และสำรองไฟล์ `data/survey.db` เป็นระยะ
