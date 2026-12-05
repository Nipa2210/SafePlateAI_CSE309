# 🥗 SafePlate AI — Smart Kitchen, Food Safety & Zero-Waste System (CSE309)

**SafePlate AI** is a full-stack multi-user web application designed to reduce household and hostel food waste, prevent allergen exposure, and promote clinical nutritionist-verified healthy meal planning.

---

## ✨ Key Features

1. **🧊 Smart Kitchen & Surplus Sharing:**
   - Track personal fridge inventory with automated expiry alerts (`Use First`, `Use Soon`, `OK`).
   - Share surplus groceries with roommates, family members, or building neighbors before they expire.
2. **🤖 AI Meal Planner (Group Workspace):**
   - **Auto-Fill Expiring Fridge Items:** One-click ingredient import prioritizing soon-to-expire items while filtering out personal allergens.
   - **Smart Gap Detection & Shopping Sync:** Automatically separates available kitchen items from missing ingredients and pushes missing items directly to the MySQL Group Shopping List.
3. **✔ Public Verified Recipe Library:**
   - Clinical nutritionist-approved meal plans with dietary category filters (`Balanced`, `High-Protein`, `Vegetarian`) and a one-click **Use This Recipe** cloning option.
4. **🔍 Packaged Food Label & Safety Scanner:**
   - Analyzes sugar, salt, and allergen risks per 100g against the user's personal allergy profile.
5. **🛒 Group Shopping & Bill Split:**
   - Real-time MySQL-synced shopping list with automatic per-person cost splitting and auto-restocking when marked bought.
6. **🩺 Clinical Nutritionist & 🛡️ Admin Portals:**
   - Dedicated audit queue for nutritionists to approve meal plans and publish food safety advisories, plus full platform control for system administrators.

---

## 🛠️ Tech Stack

- **Frontend:** HTML5, CSS3, Vanilla JavaScript (ES6+)
- **Backend:** Node.js, Express.js
- **Database:** MySQL (`mysql2` connection pool)
- **Authentication:** Custom Bearer Token Session Management

---

## 🚀 Local Setup & Installation

1. **Clone the repository:**
   ```bash
   git clone [https://github.com/Nipa2210/SafePlateAI_CSE309.git](https://github.com/Nipa2210/SafePlateAI_CSE309.git)
   cd SafePlateAI_CSE309
---
*Developed as part of CSE309 Web Application & Database Project.*

- **Contributor:** Nupur (nupurmita2411)
