const INITIAL_MILESTONES = [
  {
    id: "MS-101",
    staffName: "Dr. Lakshmi Narayanan",
    role: "Professor, Dept. of Electronics & Communication Engineering",
    department: "ECE",
    occasion: "Birthday",
    date: "2026-12-15",
    status: "Pending Review",
    generated_by: "template",
    subject: "Warm Birthday Greetings — Amrita Vishwa Vidyapeetham",
    body: "Respected Dr. Narayanan,\n\nOn behalf of the Amrita faculty and administrative team, we extend our warmest wishes on your birthday. Thank you for your dedication to teaching, research, and mentoring our students.\n\nWarm regards,\nAmrita Staff Communications"
  },
  {
    id: "MS-102",
    staffName: "Prof. Raghavendra Kulkarni",
    role: "Associate Professor, Dept. of Mechanical Engineering",
    department: "Mechanical",
    occasion: "Silver Jubilee (25 Years)",
    date: "2026-12-18",
    status: "Pending Review",
    generated_by: "llm",
    template_body: "Dear {{name}},\n\nHeartfelt congratulations on completing 25 years of service at Amrita. Your legacy in {{department}} is deeply valued.\n\nWith gratitude,\nAmrita Staff Communications",
    subject: "Celebrating 25 Years of Excellence at Amrita",
    body: "Dear Prof. Kulkarni,\n\nCongratulations on completing twenty-five distinguished years with Amrita. Your commitment to academic excellence and institutional growth continues to inspire colleagues and students alike.\n\nWith gratitude,\nAmrita Staff Communications"
  },
  {
    id: "MS-103",
    staffName: "Anitha Menon",
    role: "Senior Administrative Officer, Academic Affairs",
    department: "Administration",
    occasion: "Joining Anniversary",
    date: "2026-12-21",
    status: "Pending Review",
    generated_by: "template",
    subject: "Commemorating Your Joining Anniversary at Amrita",
    body: "Dear Anitha,\n\nWarm greetings on your joining anniversary with Amrita. We truly appreciate your steady leadership and care in supporting faculty and student operations.\n\nWarm regards,\nAmrita Staff Communications"
  },
  {
    id: "MS-104",
    staffName: "Dr. Sundaram Iyer",
    role: "Senior Professor, Dept. of Physics",
    department: "Sciences",
    occasion: "Retirement",
    date: "2026-12-28",
    status: "Pending Review",
    generated_by: "llm",
    template_body: "Respected {{name}},\n\nThank you for your dedicated years of service to Amrita. Wishing you a joyful and peaceful next chapter.\n\nWarmest wishes,\nAmrita Staff Communications",
    subject: "Heartfelt Gratitude on Your Superannuation — Amrita",
    body: "Respected Dr. Iyer,\n\nAs you mark this milestone of retirement, we thank you sincerely for years of scholarly mentorship, integrity, and service to the Amrita community. Wishing you health, peace, and fulfillment ahead.\n\nWarmest wishes,\nAmrita Staff Communications"
  }
];

const INITIAL_TEMPLATES = {
  "Birthday": {
    body: "Respected {{name}},\n\nWarmest birthday wishes from all of us at Amrita. May the year ahead bring you good health, joy, and continued fulfillment.\n\nWarm regards,\nAmrita Staff Communications",
    requiresApproval: true
  },
  "Joining Anniversary": {
    body: "Dear {{name}},\n\nCongratulations on your joining anniversary with Amrita. Thank you for your continued contributions to {{department}}.\n\nWarm regards,\nAmrita Staff Communications",
    requiresApproval: false
  },
  "Silver Jubilee (25 Years)": {
    body: "Dear {{name}},\n\nHeartfelt congratulations on completing 25 years of service at Amrita. Your legacy in {{department}} is deeply valued.\n\nWith gratitude,\nAmrita Staff Communications",
    requiresApproval: true
  },
  "Retirement": {
    body: "Respected {{name}},\n\nThank you for your dedicated years of service to Amrita. Wishing you a joyful and peaceful next chapter.\n\nWarmest wishes,\nAmrita Staff Communications",
    requiresApproval: true
  }
};

const INITIAL_AUDIT_LOGS = [];