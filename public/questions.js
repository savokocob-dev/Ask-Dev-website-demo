/* Question bank — shared by the survey page and the admin page */
window.DEVPULSE = (() => {
  const LIKERT_LABELS = ["ไม่เห็นด้วยอย่างยิ่ง", "ไม่เห็นด้วย", "เฉย ๆ", "เห็นด้วย", "เห็นด้วยอย่างยิ่ง"];

  const STATEMENTS = [
    { id: "s_speed",    text: "AI ช่วยให้ทำงานเสร็จเร็วขึ้นอย่างเห็นได้ชัด" },
    { id: "s_quality",  text: "โค้ดหรืองานที่ได้จาก AI คุณภาพพอใช้งานจริงได้" },
    { id: "s_review",   text: "ต้องใช้เวลาตรวจ แก้ และดีบักงานจาก AI มากขึ้น" },
    { id: "s_skill",    text: "กังวลว่าทักษะพื้นฐานของตัวเองจะถดถอย" },
    { id: "s_replace",  text: "กังวลว่าตำแหน่งงานอาจถูกแทนที่ด้วย AI" },
    { id: "s_expect",   text: "หัวหน้าหรือองค์กรคาดหวังผลงานมากขึ้นเพราะมี AI" },
    { id: "s_junior",   text: "Junior และคนเข้าใหม่ได้เรียนรู้น้อยลงเพราะพึ่ง AI" },
    { id: "s_security", text: "กังวลเรื่องความปลอดภัยหรือข้อมูลรั่วไหลเมื่อใช้ AI" },
    { id: "s_focus",    text: "มีเวลาโฟกัสงานออกแบบและงานเชิงคิดมากขึ้น" },
    { id: "s_enjoy",    text: "โดยรวมสนุกกับงานมากขึ้นตั้งแต่มี AI" },
  ];

  const SCALE_WORDS = {
    "-5": "แย่ลงมาก", "-4": "แย่ลงมาก", "-3": "แย่ลง", "-2": "แย่ลงเล็กน้อย", "-1": "แย่ลงเล็กน้อย",
    "0": "ไม่เปลี่ยนแปลง", "1": "ดีขึ้นเล็กน้อย", "2": "ดีขึ้นเล็กน้อย", "3": "ดีขึ้น", "4": "ดีขึ้นมาก", "5": "ดีขึ้นมาก",
  };

  const STEPS = [
    {
      key: "profile", title: "เกี่ยวกับคุณ",
      desc: "ใช้แยกมุมมองตามบทบาทเท่านั้น ไม่มีการเก็บชื่อหรืออีเมล",
      questions: [
        { id: "role", type: "radio", label: "บทบาทหลักของคุณ", required: true, other: true, options: [
          "Frontend Developer", "Backend Developer", "Full-stack Developer", "Mobile Developer",
          "DevOps / SRE / Cloud", "QA / Tester", "Data / AI / ML", "UX / UI Designer",
          "PM / PO / BA", "Security", "IT Support / Infra", "นักศึกษา / ฝึกงาน",
        ]},
        { id: "exp", type: "radio", label: "ประสบการณ์ทำงานในสาย IT", required: true, options: [
          "น้อยกว่า 1 ปี", "1–3 ปี", "3–5 ปี", "5–10 ปี", "มากกว่า 10 ปี",
        ]},
        { id: "org", type: "radio", label: "ลักษณะองค์กรที่ทำงานอยู่", required: true, options: [
          "Startup", "Software House / Agency", "บริษัทขนาดกลางถึงใหญ่", "ธนาคาร / การเงิน",
          "หน่วยงานรัฐ / รัฐวิสาหกิจ", "Freelance / ทำงานอิสระ",
        ]},
        { id: "tools", type: "checkbox", label: "เครื่องมือ AI ที่ใช้ในการทำงาน", hint: "เลือกได้หลายข้อ", required: true, other: true, cols: 2, exclusive: "ยังไม่ได้ใช้ AI ในงาน", options: [
          "GitHub Copilot", "ChatGPT", "Claude / Claude Code", "Cursor", "Gemini",
          "Windsurf / Codeium", "เครื่องมือ AI ภายในองค์กร", "ยังไม่ได้ใช้ AI ในงาน",
        ]},
        { id: "freq", type: "radio", label: "ใช้ AI ช่วยทำงานบ่อยแค่ไหน", required: true, options: [
          "ทุกวัน หลายครั้งต่อวัน", "เกือบทุกวัน", "สัปดาห์ละไม่กี่ครั้ง", "นาน ๆ ครั้ง", "ไม่ได้ใช้เลย",
        ]},
      ],
    },
    {
      key: "impact", title: "ผลกระทบต่องาน",
      desc: "คุณเห็นด้วยกับแต่ละข้อความมากน้อยแค่ไหน",
      questions: [
        { id: "likert", type: "likert", label: "ความเห็นต่อข้อความ", required: true },
        { id: "overall", type: "scale", label: "โดยรวมแล้ว AI ทำให้งานของคุณดีขึ้นหรือแย่ลง", min: -5, max: 5, required: true },
        { id: "areas", type: "checkbox", label: "งานส่วนไหนเปลี่ยนไปมากที่สุด", hint: "เลือกได้สูงสุด 3 ข้อ", max: 3, cols: 2, required: true, options: [
          "เขียนโค้ดใหม่ / Boilerplate", "ดีบักและแก้บั๊ก", "Code Review", "เขียนเทสต์",
          "เขียนเอกสาร / Spec", "ออกแบบระบบ / Architecture", "เรียนรู้เทคโนโลยีใหม่",
          "สื่อสารกับทีมและลูกค้า", "Infra / Script / Automation",
        ]},
      ],
    },
    {
      key: "concerns", title: "ปัญหาและความกังวล",
      desc: "สิ่งที่เจอจริงในงาน หรือทำให้ไม่สบายใจ",
      questions: [
        { id: "problems", type: "checkbox", label: "ปัญหาที่เจอจริงจากการใช้ AI", hint: "เลือกได้สูงสุด 3 ข้อ", max: 3, cols: 2, required: true, other: true, options: [
          "โค้ดดูถูกแต่มีบั๊กซ่อนอยู่", "AI แต่ง API หรือข้อมูลที่ไม่มีจริง", "Codebase ไม่สม่ำเสมอ อ่านยาก",
          "Pull Request ใหญ่และรีวิวยากขึ้น", "ช่องโหว่ด้านความปลอดภัย", "ข้อมูลลับหลุดไปกับ Prompt",
          "ประเด็นลิขสิทธิ์ / License", "ทีมพึ่ง AI จนแก้ปัญหาเองไม่ได้", "Deadline ถูกบีบให้สั้นลง",
          "ค่าใช้จ่ายเครื่องมือ AI",
        ]},
        { id: "career", type: "radio", label: "มองอนาคตอาชีพตัวเองอย่างไรในอีก 3 ปี", required: true, options: [
          "มั่นใจ งานจะดีขึ้น", "ค่อนข้างมั่นใจ แต่ต้องปรับตัว", "ไม่แน่ใจ", "ค่อนข้างกังวล", "กังวลมาก",
        ]},
        { id: "worry", type: "textarea", label: "เล่าปัญหาที่เจอจริง", hint: "ไม่บังคับ ยิ่งเจาะจงยิ่งช่วยได้มาก", maxLength: 600, placeholder: "เช่น ทีมเริ่มส่ง PR ที่ AI เขียนทั้งก้อน รีวิวไม่ทัน" },
      ],
    },
    {
      key: "needs", title: "สิ่งที่อยากให้มี",
      desc: "ถ้าเลือกได้ อะไรจะช่วยให้ทำงานร่วมกับ AI ได้ดีขึ้น",
      questions: [
        { id: "solutions", type: "checkbox", label: "สิ่งที่อยากได้เพื่อช่วยแก้ปัญหา", hint: "เลือกได้สูงสุด 4 ข้อ", max: 4, cols: 2, required: true, other: true, options: [
          "นโยบายการใช้ AI ที่ชัดเจนในองค์กร", "คอร์สอบรมการใช้ AI ในงานจริง",
          "เครื่องมือตรวจโค้ดจาก AI อัตโนมัติ", "AI ที่รันภายในองค์กร ข้อมูลไม่ออกนอก",
          "แนวทาง Code Review สำหรับโค้ดจาก AI", "โปรแกรม Mentor สำหรับ Junior",
          "เส้นทางอาชีพและการ Upskill ที่ชัดเจน", "Prompt และ Template กลางของทีม",
          "ตัวชี้วัดผลงานที่ไม่วัดแค่ความเร็ว", "ชุมชนแลกเปลี่ยนประสบการณ์",
          "บริษัทออกค่าเครื่องมือ AI ให้",
        ]},
        { id: "support", type: "radio", label: "ตอนนี้องค์กรสนับสนุนเรื่อง AI แค่ไหน", required: true, options: [
          "มีนโยบาย เครื่องมือ และการอบรมครบ", "มีบางส่วน", "ปล่อยให้ใช้กันเอง", "ห้ามใช้", "ไม่แน่ใจ",
        ]},
        { id: "idea", type: "textarea", label: "ถ้าขอเครื่องมือหรือบริการได้ 1 อย่าง อยากได้อะไร", hint: "ไม่บังคับ", maxLength: 600, placeholder: "เช่น บอทที่รีวิว PR แล้วอธิบายเหตุผลให้ Junior เข้าใจ" },
      ],
    },
    { key: "review", title: "ตรวจทานคำตอบ", desc: "กดที่ขั้นตอนด้านซ้ายเพื่อกลับไปแก้ได้", questions: [] },
  ];

  const signed = (n, digits = 0) => {
    const v = Number(n).toFixed(digits);
    if (Number(v) > 0) return `+${v}`;
    if (Number(v) < 0) return `−${v.slice(1)}`;
    return v;
  };

  return { LIKERT_LABELS, STATEMENTS, SCALE_WORDS, STEPS, signed };
})();
