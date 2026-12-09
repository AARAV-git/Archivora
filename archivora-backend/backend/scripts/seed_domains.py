"""Seed the shared (system) domains and topics. Idempotent: safe to run on every deploy.
    python -m scripts.seed_domains
"""
from __future__ import annotations

from sqlalchemy import select

from app.core.text import slugify
from app.db.session import session_scope
from app.models.domain import Domain
from app.models.topic import Topic

SEED: list[tuple[str, str, list[str]]] = [
    ("AI & Machine Learning", "Models, LLMs, MLOps, research papers, AI products and agents.",
     ["Large Language Models", "Generative AI", "Machine Learning Engineering", "Computer Vision", "AI Agents", "AI Research", "Responsible AI"]),
    ("Data & Analytics", "Data engineering, analytics, BI, databases and data science.",
     ["Data Engineering", "Analytics & BI", "Databases", "Data Science", "Data Governance"]),
    ("Software Engineering", "Programming, architecture, tooling and engineering practices.",
     ["System Design", "Backend", "Frontend", "Mobile", "Testing & Quality", "Open Source", "Developer Productivity"]),
    ("Cloud & DevOps", "Cloud platforms, infrastructure, CI/CD, reliability and cloud cost.",
     ["Cloud Cost Optimization", "Kubernetes & Containers", "CI/CD", "Observability", "Infrastructure as Code", "Site Reliability"]),
    ("Cybersecurity", "Security engineering, threats, privacy and compliance.",
     ["Application Security", "Threat Intelligence", "Privacy & Compliance", "Identity & Access"]),
    ("Product & Design", "Product management, UX, research and design systems.",
     ["Product Strategy", "UX Research", "UI Design", "Product Analytics"]),
    ("Business & Strategy", "Strategy, operations, industry analysis and market news.",
     ["Strategy", "Operations", "Industry News", "Consulting"]),
    ("Startups & Entrepreneurship", "Founding, fundraising, growth and venture trends.",
     ["Fundraising", "Founder Lessons", "Go-to-Market", "Venture Capital"]),
    ("Finance & Economy", "Markets, fintech, accounting, economics and investing.",
     ["Fintech", "Investing", "Economy & Policy", "Accounting & Tax"]),
    ("Marketing & Sales", "Brand, content, demand generation and sales.",
     ["Content Marketing", "Sales", "SEO & Growth", "Branding"]),
    ("Leadership & Careers", "Management, hiring, career growth and workplace culture.",
     ["Management", "Hiring & Interviews", "Career Growth", "Workplace Culture", "Productivity"]),
    ("Healthcare & Life Sciences", "Digital health, biotech, clinical and medical technology.",
     ["Digital Health", "Biotech", "Clinical Research", "Medical Devices"]),
    ("Education & Research", "Learning, academia, courses and scientific research.",
     ["Learning Resources", "Academic Research", "Courses & Certifications"]),
    ("Engineering & Hardware", "Electronics, IoT, robotics, automotive and manufacturing.",
     ["IoT & Embedded", "Robotics", "Automotive", "Manufacturing"]),
    ("Law & Policy", "Regulation, legal technology and public policy.",
     ["Regulation", "Intellectual Property", "Public Policy"]),
    ("Sustainability & Energy", "Climate, energy transition and sustainable business.",
     ["Renewable Energy", "Climate Tech", "ESG"]),
    ("Other", "Anything that does not fit another domain.", []),
]


def seed() -> tuple[int, int]:
    new_domains = new_topics = 0
    with session_scope() as db:
        for order, (name, desc, topics) in enumerate(SEED, start=1):
            slug = slugify(name, 80)
            domain = db.scalar(select(Domain).where(Domain.user_id.is_(None), Domain.slug == slug))
            if domain is None:
                domain = Domain(user_id=None, slug=slug, name=name, description=desc, sort_order=order * 10 if name != "Other" else 9999)
                db.add(domain)
                db.flush()
                new_domains += 1
            for tname in topics:
                tslug = slugify(tname, 100)
                if db.scalar(select(Topic.id).where(Topic.user_id.is_(None), Topic.domain_id == domain.id, Topic.slug == tslug)) is None:
                    db.add(Topic(domain_id=domain.id, user_id=None, slug=tslug, name=tname))
                    new_topics += 1
    return new_domains, new_topics


if __name__ == "__main__":
    d, t = seed()
    print(f"Seeded {d} new domains and {t} new topics.")
