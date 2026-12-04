export const ROLES = ["Founder / CEO", "Finance", "Operations", "Growth / Marketing", "Product", "Data / Analytics", "Other"];

export type Errors<T extends string = string> = Partial<Record<T, string>>;

export const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());

export function passwordStrength(pw: string) {
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  const s = Math.min(4, score);
  return { score: s, label: ["Too weak", "Weak", "Fair", "Good", "Strong"][s] };
}

export function validateLogin(v: { email: string; password: string }) {
  const e: Errors<"email" | "password"> = {};
  if (!v.email.trim()) e.email = "Enter your work email.";
  else if (!isEmail(v.email)) e.email = "That doesn't look like a valid email.";
  if (!v.password) e.password = "Enter your password.";
  return e;
}

export function validateRegister(v: { name: string; email: string; company: string; password: string; terms: boolean }) {
  const e: Errors<"name" | "email" | "company" | "password" | "terms"> = {};
  if (v.name.trim().length < 2) e.name = "Please enter your full name.";
  if (!isEmail(v.email)) e.email = "Enter a valid email address.";
  if (v.company.trim().length < 2) e.company = "Enter your company name.";
  if (v.password.length < 8) e.password = "Use at least 8 characters.";
  else if (passwordStrength(v.password).score < 2) e.password = "Add numbers, symbols or mixed case.";
  if (!v.terms) e.terms = "You need to accept the terms to continue.";
  return e;
}

export function validateProfile(v: { name: string; company: string; role: string }) {
  const e: Errors<"name" | "company" | "role"> = {};
  if (v.name.trim().length < 2) e.name = "Name must be at least 2 characters.";
  if (v.name.length > 80) e.name = "Name is too long.";
  if (v.company.trim().length < 2) e.company = "Company must be at least 2 characters.";
  if (!v.role) e.role = "Select a role.";
  return e;
}

export function validatePasswordChange(v: { current: string; next: string; confirm: string }) {
  const e: Errors<"current" | "next" | "confirm"> = {};
  if (!v.current) e.current = "Enter your current password.";
  if (v.next.length < 8) e.next = "Use at least 8 characters.";
  else if (passwordStrength(v.next).score < 2) e.next = "Add numbers, symbols or mixed case.";
  if (v.next !== v.confirm) e.confirm = "Passwords don't match.";
  return e;
}

export function validateLead(v: { name: string; email: string; message: string }) {
  const e: Errors<"name" | "email" | "message"> = {};
  if (v.name.trim().length < 2) e.name = "Please enter your name.";
  if (!isEmail(v.email)) e.email = "Enter a valid work email.";
  if (v.message.length > 2000) e.message = "Keep it under 2,000 characters.";
  return e;
}

const luhn = (num: string) => {
  let sum = 0, alt = false;
  for (let i = num.length - 1; i >= 0; i--) {
    let n = Number(num[i]);
    if (alt) { n *= 2; if (n > 9) n -= 9; }
    sum += n; alt = !alt;
  }
  return sum % 10 === 0;
};

export function cardBrand(num: string) {
  const n = num.replace(/\s/g, "");
  if (/^4/.test(n)) return "Visa";
  if (/^(5[1-5]|2[2-7])/.test(n)) return "Mastercard";
  if (/^3[47]/.test(n)) return "Amex";
  return "Card";
}

export function validateCard(v: { name: string; number: string; expiry: string; cvc: string }) {
  const e: Errors<"name" | "number" | "expiry" | "cvc"> = {};
  const n = v.number.replace(/\s/g, "");
  if (v.name.trim().length < 2) e.name = "Enter the name on the card.";
  if (!/^\d{13,19}$/.test(n) || !luhn(n)) e.number = "Enter a valid card number.";
  const m = /^(\d{2})\s*\/\s*(\d{2})$/.exec(v.expiry);
  if (!m) e.expiry = "Use MM / YY.";
  else {
    const mm = Number(m[1]), yy = 2000 + Number(m[2]);
    const endOfMonth = new Date(yy, mm, 0, 23, 59, 59);
    if (mm < 1 || mm > 12 || endOfMonth < new Date()) e.expiry = "This card has expired.";
  }
  if (!/^\d{3,4}$/.test(v.cvc)) e.cvc = "3–4 digits.";
  return e;
}

export const hasErrors = (e: object) => Object.keys(e).length > 0;
