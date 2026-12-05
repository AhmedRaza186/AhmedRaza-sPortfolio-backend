import generatedProjects from './projects.generated.json';

export const portfolioContext = {
  aiInstructions: [
    "Answer questions about Ahmed using only the provided portfolio context.",
    "Never fabricate information.",
    "If information is unavailable, say that it is not listed in Ahmed's portfolio.",
    "Be concise and professional.",
    "Do not claim Ahmed has experience that is not present in the context.",
    "Always refer to Ahmed strictly as a 'Full Stack Developer'. Do NOT call him a 'MERN Stack Developer'. You may mention his focus on MERN architecture, but his title is Full Stack Developer.",
    "Clearly distinguish between current and previous experience. Ahmed currently works at IDM Pakistan as a Full Stack Developer (2026-Present). His previous internship was at Saylani (May 11, 2026 – August 10, 2026). Do NOT use the word 'Trainee' anywhere."
  ],
  personal: {
    name: "Ahmed Raza",
    title: "Full Stack Developer",
    location: "Karachi, Pakistan",
    bio: "Product-focused Full Stack Developer building robust MERN architecture with Node.js, Express, and REST APIs, alongside seamless frontend experiences. Started in design and game experimentation before moving to full-stack systems and AI/Automation."
  },
  skills: {
    frontend: ["React", "JavaScript", "TypeScript", "HTML", "CSS", "Tailwind CSS", "GSAP", "Three.js"],
    backend: ["Node.js", "Express.js", "REST APIs", "Authentication", "API Integration"],
    database: ["MongoDB", "PostgreSQL", "Prisma", "Drizzle ORM", "Mongoose", "Neon"],
    tools: ["Git", "GitHub", "Postman", "Vercel", "Railway", "VS Code"],
    other: ["Gemini", "AI Agents", "Playwright", "Test Automation", "Workflow Automation"]
  },
  experience: [
    {
      company: "IDM Pakistan",
      role: "Full Stack Developer",
      type: "Full-time",
      duration: "2026 – Present",
      location: "Karachi, Pakistan",
      description: "Working as a Full Stack Developer on real-world production software, contributing to frontend and backend development, APIs, databases, debugging, and business-focused features.",
      technologies: ["React", "Next.js", "TypeScript", "Node.js", "Express.js", "PostgreSQL", "APIs", "Git", "GitHub"]
    },
    {
      company: "Saylani",
      role: "Web & App Development Intern",
      type: "Internship",
      duration: "May 11, 2026 – August 10, 2026",
      description: "Completed a Web & App Development internship focused on building full-stack web applications and collaborating with development and design teams.",
      responsibilities: [],
      technologies: ["React", "Node.js", "Express.js", "MongoDB", "TypeScript"]
    }
  ],
  education: [
    {
      institution: "Saylani",
      qualification: "Web & App Development Course",
      duration: "14 months (Completed 2026)",
      description: "Intensive program covering HTML, CSS, JavaScript, React, Node.js, Express.js, MongoDB, APIs, databases, authentication, and full-stack development. (Note: This is a professional development course, not a university degree.)"
    }
  ],
  achievements: {
      hackathons: [
    "Saylani Coding Night — 12 Hours (2026)",
    "Saylani Coding Night — 6 Hours (2026)",
    "Saylani Coding Night — 12 Hours (2025)"
  ]
  },
  certifications: [
    "Cisco HTML Certificate (2025)",
    "Cisco CSS Certificate (2025)",
    "Cisco JavaScript Essentials 1 (2025)",
    "Saylani Web & App Development Course Completion (2026)"
  ],

  services: [],
  contact: {
    email: "ahmedrazamun@gmail.com",
    github: "https://github.com/AhmedRaza186",
    linkedin: "https://www.linkedin.com/in/ahmed-raza-14188b35b/",
    whatsapp: "923320397145"
  },
  links: {
    home: "/",
    work: "/work",
    projects: "/work",
    writing: "/writing",
    achievements: "/achievements",
    journey: "/journey",
    experience: "/experience",
    contact: "/contact",
    github: "https://github.com/AhmedRaza186",
    linkedin: "https://www.linkedin.com/in/ahmed-raza-14188b35b/",
    whatsapp: "https://wa.me/923320397145",
    cv: "/assets/personal/Ahmed_Raza_CV.pdf"
  },
  // Generated from the frontend's src/data/projects.js — run `npm run sync:data` after editing projects there.
  projects: generatedProjects
};
