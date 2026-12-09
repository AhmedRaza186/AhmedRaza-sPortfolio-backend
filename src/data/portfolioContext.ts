import generatedProjects from './projects.generated.json';
import generatedServices from './services.generated.json';
import generatedWriting from './writing.generated.json';

export const portfolioContext = {
  aiInstructions: [
    "Answer questions about Ahmed using only the provided portfolio context.",
    "Never fabricate information.",
    "If information is unavailable, say that it is not listed in Ahmed's portfolio.",
    "Be concise and professional.",
    "Do not claim Ahmed has experience that is not present in the context.",
    "Always refer to Ahmed strictly as a 'Full Stack Developer'. Do NOT call him a 'MERN Stack Developer'. You may mention his focus on MERN architecture, but his title is Full Stack Developer.",
    "Clearly distinguish between current and previous experience. Ahmed currently works at Graymat (graymat.ai, part of IDM Pakistan) as a Full Stack Engineer (Aug 2026 – Present). His previous internship was at Saylani (May 11, 2026 – August 10, 2026). Do NOT use the word 'Trainee' anywhere."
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
      company: "Graymat (IDM Pakistan)",
      role: "Full Stack Engineer",
      type: "Full-time",
      duration: "Aug 2026 – Present",
      location: "Karachi, Pakistan",
      website: "https://graymat.ai",
      description: "Builds graymat.ai, an operations platform for cash-on-delivery brands (orders, warehouse, couriers, ads, finance), running Elyscents in six countries.",
      responsibilities: [
        "Ships features to a live multi-tenant platform built with Next.js, TypeScript, PostgreSQL and Drizzle.",
        "Moved 20+ background jobs to a per-client pipeline with shadow runs, locks and failure alerts.",
        "Built Meta and TikTok ad attribution, warehouse return scanning, POS and Saudi courier integration.",
        "Owns the graymat.ai website, including an AI-agent setup (MCP) so merchants connect through Claude or ChatGPT."
      ],
      technologies: ["Next.js", "TypeScript", "Node.js", "PostgreSQL", "Drizzle ORM", "MCP", "Git", "GitHub"]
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

  // From the frontend's pricing.js (npm run sync:data). Prices are per visitor region.
  services: generatedServices,
  pricingNote: "Prices are starting points. The final number depends on what you need, and you get a fixed quote before anything starts.",
  writing: generatedWriting,
  contact: {
    email: "ahmedrazamun@gmail.com",
    github: "https://github.com/AhmedRaza186",
    linkedin: "https://www.linkedin.com/in/ahmed-raza-mun/",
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
    linkedin: "https://www.linkedin.com/in/ahmed-raza-mun/",
    whatsapp: "https://wa.me/923320397145",
    cv: "/assets/personal/Ahmed_Raza_CV.pdf"
  },
  // Generated from the frontend's src/data/projects.js — run `npm run sync:data` after editing projects there.
  projects: generatedProjects
};
