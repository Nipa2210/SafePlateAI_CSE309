let currentUserKey = sessionStorage.getItem("safeplate_active_user") || null;

// Ensure default groups exist
if (!appState.groups) {
  appState.groups = [
    { code: "SP-304H", name: "Hall-2 Room 304", type: "Hostel / Shared Flat" },
    { code: "SP-992F", name: "Akter Family Kitchen", type: "Family Kitchen" },
    { code: "SP-410B", name: "Banani Apt Building C", type: "Solo + Building Neighbors" }
  ];
}

// Ensure login credentials & Admin account exist
function ensureAuthAccounts() {
  const defaults = {
    member1: { username: "nipa", password: "1234" },
    member2: { username: "nupur", password: "1234" },
    family1: { username: "akter", password: "1234" },
    solo1: { username: "tanvir", password: "1234" },
    nutritionist: { username: "dr.rahman", password: "1234" }
  };

  Object.keys(defaults).forEach(key => {
    if (appState.users[key]) {
      if (!appState.users[key].username) appState.users[key].username = defaults[key].username;
      if (!appState.users[key].password) appState.users[key].password = defaults[key].password;
    }
  });

  if (!appState.users.admin1) {
    appState.users.admin1 = {
      name: "System Admin",
      username: "admin",
      password: "admin123",
      roleType: "admin",
      group: "Platform Wide",
      livingType: "Administrator",
      allergy: "None"
    };
  }
  saveState();
}
ensureAuthAccounts();

// --- SWITCH BETWEEN SIGN IN & NEW MEMBER REGISTRATION ---
function switchAuthMode(mode) {
  const loginForm = document.getElementById("loginForm");
  const regForm = document.getElementById("registerForm");
  const tabLogin = document.getElementById("tabBtnLogin");
  const tabReg = document.getElementById("tabBtnRegister");

  if (mode === "register") {
    loginForm.style.display = "none";
    regForm.style.display = "flex";
    tabLogin.classList.remove("active");
    tabReg.classList.add("active");
  } else {
    regForm.style.display = "none";
    loginForm.style.display = "flex";
    tabReg.classList.remove("active");
    tabLogin.classList.add("active");
  }
}


// Activate a user returned by the MySQL backend
function activateDatabaseUser(user) {
  // Keep existing demo keys where possible so old demo data still works
  let userKey = Object.keys(appState.users).find(
    key => appState.users[key].username === user.username
  );

  if (!userKey) {
    userKey = "dbuser_" + user.id;
  }

  const previousUser = appState.users[userKey] || {};

  appState.users[userKey] = {
    ...previousUser,
    id: user.id,
    name: user.name,
    username: user.username,
    roleType: user.roleType,
    livingType: user.livingType,
    allergy: user.allergy,
    groupId: user.groupId,
    group: user.group
  };

  currentUserKey = userKey;
  sessionStorage.setItem("safeplate_active_user", userKey);
}

// --- SIGN IN HANDLER ---
document.getElementById("loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();

  const username = document.getElementById("loginUsername").value.trim();
  const password = document.getElementById("loginPassword").value;
  const errEl = document.getElementById("loginError");

  try {
    const response = await fetch("/api/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ username, password })
    });

    const result = await response.json();

    if (!response.ok) {
      errEl.textContent = result.message || "Invalid username or password.";
      errEl.style.display = "block";
      return;
    }

    sessionStorage.setItem("safeplate_token", result.token);
    activateDatabaseUser(result.user);

    errEl.style.display = "none";
    document.getElementById("loginScreen").style.display = "none";
    document.getElementById("appShell").style.display = "block";

    initUserSession();

    // Load inventory items from MySQL
    await loadInventoryFromDatabase();
    await loadShoppingFromDatabase();
    await loadGroupsFromDatabase();

    if (appState.users[currentUserKey]?.roleType === "admin") {
    await loadAdminUsersFromDatabase();
}
    // Display the updated inventory
    renderAll();

  } catch (error) {
    console.error("Login error:", error);
    errEl.textContent = "Unable to connect to the server.";
    errEl.style.display = "block";
  }
});

// --- NEW MEMBER SELF-REGISTRATION ---
document.getElementById("registerForm").addEventListener("submit", async (e) => {
  e.preventDefault();

  const name = document.getElementById("regName").value.trim();
  const username = document.getElementById("regUsername").value.trim().toLowerCase();
  const password = document.getElementById("regPassword").value;
  const livingType = document.getElementById("regLiving").value;
  const allergy = document.getElementById("regAllergy").value.trim() || "None";
  const inviteCode = document.getElementById("regInviteCode").value.trim().toUpperCase();
  const errEl = document.getElementById("regError");

  try {
    const response = await fetch("/api/register", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        name,
        username,
        password,
        livingType,
        allergy,
        inviteCode
      })
    });

    const result = await response.json();

    if (!response.ok) {
      errEl.textContent = result.message || "Registration failed.";
      errEl.style.display = "block";
      return;
    }

    sessionStorage.setItem("safeplate_token", result.token);
    activateDatabaseUser(result.user);

    errEl.style.display = "none";
    e.target.reset();

    document.getElementById("loginScreen").style.display = "none";
    document.getElementById("appShell").style.display = "block";

    initUserSession();

    // Load inventory items from MySQL
    await loadInventoryFromDatabase();
    await loadShoppingFromDatabase();
    await loadGroupsFromDatabase();
    // Display the updated inventory
    renderAll();

    alert(`Welcome to SafePlate AI, ${result.user.name}! Your account is ready.`);

  } catch (error) {
    console.error("Registration error:", error);
    errEl.textContent = "Unable to connect to the server.";
    errEl.style.display = "block";
  }
});

function quickLogin(username, password) {
  switchAuthMode("login");
  document.getElementById("loginUsername").value = username;
  document.getElementById("loginPassword").value = password;
  document.getElementById("loginForm").dispatchEvent(new Event("submit"));
}


async function logout() {
  const token = sessionStorage.getItem("safeplate_token");

  try {
    if (token) {
      await fetch("/api/logout", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${token}`
        }
      });
    }
  } catch (error) {
    console.error("Logout error:", error);
  }

  currentUserKey = null;
  sessionStorage.removeItem("safeplate_active_user");
  sessionStorage.removeItem("safeplate_token");

  document.getElementById("appShell").style.display = "none";
  document.getElementById("loginScreen").style.display = "flex";
  document.getElementById("loginForm").reset();
}

function initUserSession() {
  const user = appState.users[currentUserKey];
  if (!user) return;

  document.body.className = `theme-${user.roleType}`;
  document.getElementById("roleBadge").textContent =
    user.roleType === "admin"
      ? "🛡️ System Admin"
      : user.roleType === "nutritionist"
      ? "🩺 Nutritionist Portal"
      : `🏠 ${user.livingType}`;

  document.getElementById("userMeta").textContent =
    user.roleType === "admin"
      ? `Full Platform Control • ${Object.keys(appState.users).length} Users`
      : user.roleType === "nutritionist"
      ? `${user.specialty || "Clinical Nutrition"} • ID: ${user.licenseId || "N/A"}`
      : `Circle: ${user.group} | Allergy: ${user.allergy}`;

  applyRoleAccess();
  renderAll();
}

function applyRoleAccess() {
  const user = appState.users[currentUserKey];
  const buttons = document.querySelectorAll(".nav-item");
  let firstAllowed = null;

  buttons.forEach(btn => {
    const allowed = btn.getAttribute("data-roles").split(",");
    if (allowed.includes(user.roleType)) {
      btn.style.display = "block";
      if (!firstAllowed) firstAllowed = btn;
    } else {
      btn.style.display = "none";
      btn.classList.remove("active");
    }
  });

  if (firstAllowed) {
    showTab(firstAllowed.getAttribute("data-tab"), firstAllowed);
  }
}

function showTab(tabName, clickedBtn) {
  document.querySelectorAll(".tab-section").forEach(s => s.classList.remove("active"));
  document.querySelectorAll(".nav-item").forEach(b => b.classList.remove("active"));
  document.getElementById(`tab-${tabName}`).classList.add("active");
  if (clickedBtn) clickedBtn.classList.add("active");
}

// --- 1. KITCHEN & SURPLUS ---

document.getElementById("addInventoryForm").addEventListener("submit", async (e) => {
  e.preventDefault();

  const name = document.getElementById("itemName").value.trim();
  const qty = document.getElementById("itemQty").value.trim();
  const daysLeft = parseInt(document.getElementById("itemDays").value);

  try {
    const response = await fetch("/api/inventory", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": "Bearer " + sessionStorage.getItem("safeplate_token")
      },
      body: JSON.stringify({ name, qty, daysLeft })
    });

    const result = await response.json();

    if (!response.ok) {
      alert(result.message || "Could not add inventory item.");
      return;
    }

    e.target.reset();

    await loadInventoryFromDatabase();
    renderAll();

    alert("Inventory item saved successfully!");

  } catch (error) {
    console.error("Add inventory error:", error);
    alert("Could not connect to the server.");
  }
});



async function shareMyItem(id) {
  await updateInventoryStatus(id, "share");
}

async function unshareMyItem(id) {
  await updateInventoryStatus(id, "unshare");
}

async function updateInventoryStatus(id, action) {
  try {
    const response = await fetch(`/api/inventory/${id}/${action}`, {
      method: "PATCH",
      headers: {
        "Authorization": "Bearer " + sessionStorage.getItem("safeplate_token")
      }
    });

    const result = await response.json();

    if (!response.ok) {
      alert(result.message || "Could not update item.");
      return;
    }

    await loadInventoryFromDatabase();
    renderAll();

  } catch (error) {
    console.error("Inventory update error:", error);
    alert("Could not connect to the server.");
  }
}


// Send claim/release requests to the MySQL database
async function updateClaimStatus(id, action) {
  try {
    const response = await fetch(`/api/inventory/${id}/${action}`, {
      method: "PATCH",
      headers: {
        "Authorization": "Bearer " + sessionStorage.getItem("safeplate_token")
      }
    });

    const result = await response.json();

    if (!response.ok) {
      alert(result.message || "Could not update item status.");
      return;
    }

    // Reload inventory from MySQL
    await loadInventoryFromDatabase();
    renderAll();

  } catch (error) {
    console.error("Inventory claim/release error:", error);
    alert("Could not connect to the server.");
  }
}


// Claim a surplus item
function claimSurplusItem(id) {
  updateClaimStatus(id, "claim");
}


// Release a claimed item
function cancelOrReleaseClaim(id) {
  updateClaimStatus(id, "release");
}

// Mark an item as taken
function markItemTaken(id) {
  updateInventoryAction(id, "taken");
}


// Delete an inventory item
async function deleteMyItem(id) {
  const confirmDelete = confirm("Are you sure you want to delete this item?");

  if (!confirmDelete) return;

  try {
    const response = await fetch(`/api/inventory/${id}`, {
      method: "DELETE",
      headers: {
        "Authorization": "Bearer " + sessionStorage.getItem("safeplate_token")
      }
    });

    const result = await response.json();

    if (!response.ok) {
      alert(result.message || "Could not delete item.");
      return;
    }

    await loadInventoryFromDatabase();
    renderAll();

    alert("Item deleted successfully!");

  } catch (error) {
    console.error("Delete inventory error:", error);
    alert("Could not connect to the server.");
  }
}


// Perform inventory actions through the backend
async function updateInventoryAction(id, action) {
  try {
    const response = await fetch(`/api/inventory/${id}/${action}`, {
      method: "PATCH",
      headers: {
        "Authorization": "Bearer " + sessionStorage.getItem("safeplate_token")
      }
    });

    const result = await response.json();

    if (!response.ok) {
      alert(result.message || "Could not update item.");
      return;
    }

    await loadInventoryFromDatabase();
    renderAll();

  } catch (error) {
    console.error("Inventory action error:", error);
    alert("Could not connect to the server.");
  }
}

async function loadInventoryFromDatabase() {
  try {
    const response = await fetch("/api/inventory", {
      headers: {
        "Authorization": "Bearer " + sessionStorage.getItem("safeplate_token")
      }
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.message || "Failed to load inventory.");
    }

    appState.inventory = result.items;
    
  } catch (error) {
    console.error("Load inventory error:", error);
    alert("Could not load inventory from database.");
  }
}

function renderInventory() {
  const user = appState.users[currentUserKey];
  const myList = document.getElementById("myFridgeList");
  const surplusList = document.getElementById("groupSurplusList");
  myList.innerHTML = "";
  surplusList.innerHTML = "";

  document.getElementById("kitchenGreeting").textContent = `${user.name}'s Kitchen (${user.group})`;

  if (user.livingType === "Family Kitchen") {
    document.getElementById("surplusBoardTitle").textContent = "🏡 Family Kitchen Shared Items";
    document.getElementById("surplusHint").textContent = "Ingredients tagged by family members to cook first.";
  } else if (user.livingType === "Solo + Building Neighbors") {
    document.getElementById("surplusBoardTitle").textContent = `🏢 Building Neighbors Surplus (${user.group})`;
    document.getElementById("surplusHint").textContent = "Extra groceries shared by verified neighbors in your building.";
  } else {
    document.getElementById("surplusBoardTitle").textContent = "🤝 Roommate Surplus Board";
    document.getElementById("surplusHint").textContent = "Claim roommates' expiring items, or cancel claim if plans change.";
  }

  const myItems = appState.inventory.filter(i => i.owner === user.name && i.status !== "taken");
  const circleSurplus = appState.inventory.filter(
    i => i.group === user.group && i.owner !== user.name && (i.status === "available" || i.status === "claimed")
  );
  const takenHistory = appState.inventory.filter(i => i.group === user.group && i.status === "taken");

  const expiringCount = myItems.filter(i => i.daysLeft <= 2).length;
  document.getElementById("expiryAlertPill").textContent = `⚠️ ${expiringCount} expiring soon`;

  if (myItems.length === 0) {
    myList.innerHTML = `<p class="card-hint">No active items in your fridge.</p>`;
  } else {
    myItems.forEach(item => {
      const expiryBadge = item.daysLeft <= 1
        ? `<span class="badge badge-first">Use First (${item.daysLeft}d)</span>`
        : item.daysLeft <= 3
        ? `<span class="badge badge-soon">Use Soon (${item.daysLeft}d)</span>`
        : `<span class="badge badge-ok">OK (${item.daysLeft}d)</span>`;

      let statusTag = "";
      let buttonsHTML = "";

      if (item.status === "private") {
        buttonsHTML = `
          <button type="button" class="btn-small btn-share" onclick="shareMyItem(${item.id})">Share Surplus</button>
          <button type="button" class="btn-small btn-danger" onclick="deleteMyItem(${item.id})">✕</button>
        `;
      } else if (item.status === "available") {
        statusTag = `<span class="badge badge-soon">Shared (Unclaimed)</span>`;
        buttonsHTML = `
          <button type="button" class="btn-small btn-undo" onclick="unshareMyItem(${item.id})">Unshare</button>
          <button type="button" class="btn-small btn-danger" onclick="deleteMyItem(${item.id})">✕</button>
        `;
      } else if (item.status === "claimed") {
        statusTag = `<span class="badge badge-reserved">Reserved by ${item.claimedBy}</span>`;
        buttonsHTML = `
          <button type="button" class="btn-small btn-taken" onclick="markItemTaken(${item.id})">✔ Confirm Taken</button>
          <button type="button" class="btn-small btn-undo" onclick="cancelOrReleaseClaim(${item.id})">Release</button>
        `;
      }

      myList.innerHTML += `
        <div class="item-row">
          <div>
            <strong>${item.name}</strong> (${item.qty})<br/>
            <div style="margin-top:4px;display:flex;gap:5px;flex-wrap:wrap;">${expiryBadge} ${statusTag}</div>
          </div>
          <div class="action-group">${buttonsHTML}</div>
        </div>
      `;
    });
  }

  if (circleSurplus.length === 0) {
    surplusList.innerHTML = `<p class="card-hint">No active surplus shared in ${user.group} right now.</p>`;
  } else {
    circleSurplus.forEach(item => {
      let actionHTML = "";
      if (item.status === "available") {
        actionHTML = `<button type="button" class="btn-small btn-claim" onclick="claimSurplusItem(${item.id})">Claim Item</button>`;
      } else if (item.status === "claimed" && item.claimedBy === user.name) {
        actionHTML = `
          <button type="button" class="btn-small btn-taken" onclick="markItemTaken(${item.id})">✔ Picked Up</button>
          <button type="button" class="btn-small btn-undo" onclick="cancelOrReleaseClaim(${item.id})">Cancel Claim</button>
        `;
      } else {
        actionHTML = `<span class="badge badge-reserved">Reserved by ${item.claimedBy}</span>`;
      }

      surplusList.innerHTML += `
        <div class="item-row">
          <div>
            <strong>${item.name}</strong> (${item.qty})<br/>
            <small style="color:#4b5563;">From <strong>${item.owner}</strong> • Expires in ${item.daysLeft}d</small>
          </div>
          <div class="action-group">${actionHTML}</div>
        </div>
      `;
    });
  }

  if (takenHistory.length > 0) {
    surplusList.innerHTML += `<div style="margin-top:10px;border-top:1px dashed #ccc;padding-top:8px;">
      <small style="color:#6b7280;"><strong>Completed Pickups (Saved from Waste):</strong></small>
      ${takenHistory.map(t => `<div style="font-size:0.8rem;color:#15803d;">✔ ${t.name} (${t.qty}) — shared by ${t.owner}, taken by ${t.claimedBy}</div>`).join("")}
    </div>`;
  }
}

// --- 2. AI MEAL PLANNER + REVIEWS + DELETE ---
document.getElementById("mealPlannerForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const user = appState.users[currentUserKey];
  const rawInput = document.getElementById("mealIngredients").value;
  const maxBudget = parseInt(document.getElementById("mealBudget").value);
  const maxTime = parseInt(document.getElementById("mealTime").value);
  const pref = document.getElementById("mealPref").value;

  const enteredList = rawInput.split(",").map(s => s.trim()).filter(Boolean);
  const mainItem = enteredList[0] || "Egg";
  const secondItem = enteredList[1] || "Spinach";

  const availableInFridge = appState.inventory
    .filter(i => i.status !== "taken" && (i.owner === user.name || i.claimedBy === user.name))
    .map(i => i.name.toLowerCase());

  const haveItems = [];
  const missingItems = [];
  enteredList.forEach(ing => {
    const found = availableInFridge.some(f => f.includes(ing.toLowerCase()) || ing.toLowerCase().includes(f));
    if (found) haveItems.push(ing);
    else missingItems.push(ing);
  });

  const estCost = Math.min(maxBudget, Math.max(65, Math.round(maxBudget * 0.75)));
  const estTime = Math.min(maxTime, 20);

  const dishes = pref === "Vegetarian"
    ? `1) ${mainItem} & ${secondItem} Bhaji + 2 Ruti  |  2) Masoor Dal & Steamed Rice`
    : `1) Quick ${mainItem} & ${secondItem} Curry + Rice  |  2) Boiled Egg & Cucumber Salad`;

  const steps = [
    `Prep (5 mins): Wash and chop ${mainItem} and ${secondItem} into bite-sized pieces.`,
    `Cook (${estTime - 5} mins): Sauté garlic, onion, and turmeric in 1.5 tsp oil; add ${mainItem} and cook thoroughly on medium heat.`,
    `Serve Balanced Plate: Pair 1/2 plate vegetables, 1/4 protein (${mainItem}), and 1/4 rice or 2 whole-wheat ruti.`
  ];

  appState.mealPlans.unshift({
    id: Date.now(),
    author: user.name,
    group: user.group,
    pref,
    budget: estCost,
    time: estTime,
    dishes,
    steps,
    haveItems,
    missingItems,
    calories: pref === "High-Protein" ? 780 : 640,
    ingredientsRaw: rawInput,
    aiSafetyTip: `Cook ${mainItem} to safe internal temperature (>74°C); refrigerate leftovers within 1 hour.`,
    status: "pending",
    nutritionistNote: "",
    verifiedBy: null,
    reviews: []
  });

  saveState();
  renderAll();
});

function deleteMealPlan(id) {
  if (!confirm("Delete this meal plan?")) return;
  appState.mealPlans = appState.mealPlans.filter(p => p.id !== id);
  saveState();
  renderAll();
}

function addMissingToShopping(planId) {
  const user = appState.users[currentUserKey];
  const plan = appState.mealPlans.find(p => p.id === planId);
  if (!plan || !plan.missingItems || plan.missingItems.length === 0) return;

  plan.missingItems.forEach(item => {
    appState.shoppingList.push({
      id: Date.now() + Math.random(),
      item: `${item} (for ${plan.author}'s meal)`,
      addedBy: user.name,
      group: user.group,
      price: 60,
      bought: false
    });
  });

  plan.missingItems = [];
  saveState();
  renderAll();
  alert("Missing ingredients added to your Group Shopping List!");
}

function verifyMealPlan(id) {
  const note = document.getElementById(`note-${id}`).value || "Verified safe, hygienic, and balanced.";
  const plan = appState.mealPlans.find(p => p.id === id);
  if (plan) {
    plan.status = "verified";
    plan.nutritionistNote = note;
    plan.verifiedBy = appState.users[currentUserKey].name;
  }
  saveState();
  renderAll();
}

function addReview(id) {
  const input = document.getElementById(`rev-${id}`);
  const rating = document.getElementById(`rate-${id}`).value;
  if (!input.value.trim()) return;

  const user = appState.users[currentUserKey];
  const plan = appState.mealPlans.find(p => p.id === id);
  plan.reviews.push({
    id: Date.now(),
    author: user.name,
    context: user.livingType,
    rating: rating,
    text: input.value.trim()
  });
  saveState();
  renderAll();
}

function deleteReview(planId, reviewIndex) {
  const plan = appState.mealPlans.find(p => p.id === planId);
  if (plan) {
    plan.reviews.splice(reviewIndex, 1);
    saveState();
    renderAll();
  }
}

function renderMealPlans() {
  const user = appState.users[currentUserKey];
  const plannerContainer = document.getElementById("mealPlansList");
  const auditContainer = document.getElementById("auditQueueList");
  const verifiedContainer = document.getElementById("verifiedDirList");
  plannerContainer.innerHTML = "";
  auditContainer.innerHTML = "";
  verifiedContainer.innerHTML = "";

  appState.mealPlans.forEach(plan => {
    const hasAllergyRisk =
      user.allergy && user.allergy !== "None" &&
      plan.ingredientsRaw.toLowerCase().includes(user.allergy.toLowerCase());

    const allergyBanner = hasAllergyRisk
      ? `<p style="background:#fee2e2;color:#b91c1c;padding:7px;border-radius:6px;font-size:0.82rem;margin-bottom:8px;">
           🚨 <strong>Personal Allergy Alert:</strong> Contains <u>${user.allergy}</u>!
         </p>`
      : "";

    const statusBadge = plan.status === "verified"
      ? `<span class="badge badge-verified">✔ Verified by ${plan.verifiedBy}</span>`
      : `<span class="badge badge-pending">⏳ Pending Audit</span>`;

    const canDelete = plan.author === user.name || user.roleType === "nutritionist" || user.roleType === "admin";
    const deleteBtn = canDelete
      ? `<button type="button" class="btn-small btn-danger" onclick="deleteMealPlan(${plan.id})">🗑️ Delete</button>`
      : "";

    const haveHTML = (plan.haveItems && plan.haveItems.length > 0)
      ? `<span class="badge badge-ok">✔ In Kitchen: ${plan.haveItems.join(", ")}</span>`
      : "";
    const missingHTML = (plan.missingItems && plan.missingItems.length > 0)
      ? `<div style="margin-top:6px;display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
           <span class="badge badge-first">Missing: ${plan.missingItems.join(", ")}</span>
           <button type="button" class="btn-small btn-share" onclick="addMissingToShopping(${plan.id})">+ Add to Shopping List</button>
         </div>`
      : "";

    const stepsHTML = (plan.steps && plan.steps.length > 0)
      ? `<details style="margin:8px 0;background:#f8fafc;padding:8px 10px;border-radius:6px;border:1px solid #e2e8f0;">
           <summary style="cursor:pointer;font-weight:600;font-size:0.85rem;color:#1b5e20;">📖 View Step-by-Step Recipe (${plan.time} mins)</summary>
           <ol style="padding-left:18px;margin-top:6px;font-size:0.83rem;color:#374151;line-height:1.5;">
             ${plan.steps.map(st => `<li>${st}</li>`).join("")}
           </ol>
         </details>`
      : "";

    const reviewsHTML = plan.reviews.map((r, idx) => {
      const revAuthor = typeof r === "string" ? r.split(":")[0] : r.author;
      const revContext = typeof r === "object" && r.context ? ` <span style="color:#6b7280;font-size:0.75rem;">(${r.context})</span>` : "";
      const revRating = typeof r === "object" && r.rating ? ` <span>${r.rating}</span>` : "";
      const revText = typeof r === "string" ? r.split(":").slice(1).join(":") : r.text;
      const delRevBtn = (revAuthor === user.name || user.roleType === "admin")
        ? `<button type="button" onclick="deleteReview(${plan.id}, ${idx})" style="border:none;background:none;color:#b91c1c;cursor:pointer;font-size:0.75rem;margin-left:6px;">[Delete]</button>`
        : "";
      return `<li><strong>${revAuthor}</strong>${revContext}${revRating}: ${revText} ${delRevBtn}</li>`;
    }).join("") || "<li>No peer reviews yet — share how it turned out!</li>";

    const cardHTML = `
      <div class="card">
        ${allergyBanner}
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">
          <div><strong>By ${plan.author}</strong> <span style="font-size:0.8rem;color:#6b7280;">(${plan.pref})</span></div>
          <div style="display:flex;gap:6px;align-items:center;">${statusBadge} ${deleteBtn}</div>
        </div>
        <p style="font-size:0.95rem;margin-bottom:4px;"><strong>Balanced Menu:</strong> ${plan.dishes}</p>
        <p style="font-size:0.84rem;color:#4b5563;margin-bottom:8px;">
          🔥 ${plan.calories} kcal &nbsp;•&nbsp; 💰 Est. Tk ${plan.budget} &nbsp;•&nbsp; ⏱️ ${plan.time} mins
        </p>
        ${haveHTML}
        ${missingHTML}
        ${stepsHTML}
        <p style="background:#fffbeb;padding:8px;border-radius:6px;font-size:0.83rem;margin:8px 0;">
          <strong>⚠️ Food Safety Check:</strong> ${plan.aiSafetyTip}
        </p>
        ${plan.nutritionistNote ? `<p style="background:#ecfdf5;padding:8px;border-radius:6px;font-size:0.83rem;color:#065f46;"><strong>🩺 Nutritionist Note (${plan.verifiedBy}):</strong> ${plan.nutritionistNote}</p>` : ""}
        <div style="margin-top:10px;border-top:1px solid #eee;padding-top:8px;">
          <small><strong>Peer Cooking Reviews:</strong></small>
          <ul style="padding-left:16px;font-size:0.82rem;color:#374151;margin:4px 0;">${reviewsHTML}</ul>
          <div style="display:flex;gap:6px;margin-top:6px;">
            <select id="rate-${plan.id}" style="max-width:95px;padding:6px;">
              <option value="⭐⭐⭐⭐⭐">5 ★</option>
              <option value="⭐⭐⭐⭐">4 ★</option>
              <option value="⭐⭐⭐">3 ★</option>
              <option value="⭐⭐">2 ★</option>
              <option value="⭐">1 ★</option>
            </select>
            <input type="text" id="rev-${plan.id}" placeholder="Share actual time, cost, or taste..." style="padding:6px;" />
            <button type="button" class="btn-small btn-primary" onclick="addReview(${plan.id})">Post</button>
          </div>
        </div>
      </div>
    `;
    plannerContainer.innerHTML += cardHTML;

    if (plan.status === "pending") {
      auditContainer.innerHTML += `
        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <h4>Audit Request • By ${plan.author}</h4>
            <button type="button" class="btn-small btn-danger" onclick="deleteMealPlan(${plan.id})">🗑️ Reject & Remove</button>
          </div>
          <p style="margin:6px 0;"><strong>Proposed Menu:</strong> ${plan.dishes}</p>
          <p style="font-size:0.84rem;color:#4b5563;">Ingredients: ${plan.ingredientsRaw} (Est. Tk ${plan.budget})</p>
          <p style="font-size:0.84rem;color:#b45309;margin:6px 0;">AI Safety Flag: ${plan.aiSafetyTip}</p>
          <input type="text" id="note-${plan.id}" placeholder="Add clinical nutrition & hygiene note..." style="width:100%;margin:8px 0;" />
          <button type="button" class="btn-small btn-verify" onclick="verifyMealPlan(${plan.id})">✔ Approve & Issue Verified Badge</button>
        </div>
      `;
    } else {
      verifiedContainer.innerHTML += cardHTML;
    }
  });

  if (auditContainer.innerHTML === "") {
    auditContainer.innerHTML = `<div class="card"><p>All submitted meal plans have been audited!</p></div>`;
  }
}

// --- 3. LABEL SCANNER & ADVISORIES ---
function fillLabelPreset(name, sugar, salt, allergens) {
  document.getElementById("prodName").value = name;
  document.getElementById("prodSugar").value = sugar;
  document.getElementById("prodSalt").value = salt;
  document.getElementById("prodAllergens").value = allergens;
  document.getElementById("labelCheckForm").dispatchEvent(new Event("submit"));
}

document.getElementById("labelCheckForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const user = appState.users[currentUserKey];
  const name = document.getElementById("prodName").value;
  const sugar = parseFloat(document.getElementById("prodSugar").value);
  const salt = parseFloat(document.getElementById("prodSalt").value);
  const allergens = document.getElementById("prodAllergens").value;

  const sugarLevel = sugar > 15 ? "HIGH" : sugar > 5 ? "MEDIUM" : "LOW";
  const saltLevel = salt > 1.5 ? "HIGH" : salt > 0.3 ? "MEDIUM" : "LOW";
  const allergyMatch =
    user.allergy && user.allergy !== "None" && allergens.toLowerCase().includes(user.allergy.toLowerCase());

  const gradeBadge = allergyMatch
    ? `<span class="badge badge-first">GRADE: UNSAFE (ALLERGEN)</span>`
    : (sugarLevel === "HIGH" || saltLevel === "HIGH")
    ? `<span class="badge badge-soon">GRADE C • Limit Intake</span>`
    : `<span class="badge badge-ok">GRADE A • Safe Choice</span>`;

  document.getElementById("labelResultBox").innerHTML = `
    <div style="padding:12px;border-radius:8px;background:#f8fafc;border:1px solid #cbd5e1;">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
        <strong>${name} (Per 100g)</strong>
        ${gradeBadge}
      </div>
      <p style="margin-top:8px;font-size:0.88rem;">
        • Sugar: <strong>${sugar}g (${sugarLevel})</strong><br/>
        • Salt: <strong>${salt}g (${saltLevel})</strong><br/>
        • Listed Allergens: <strong>${allergens || "None"}</strong>
      </p>
      ${allergyMatch ? `<p style="color:#b91c1c;font-weight:700;margin-top:6px;">🚨 DANGER: Matches your ${user.allergy} allergy!</p>` : ""}
    </div>
  `;
});


// --- 4. GROUP SHOPPING ---
// Add shopping item to MySQL
document.getElementById("addShoppingForm").addEventListener("submit", async (e) => {
  e.preventDefault();

  const item = document.getElementById("shopItem").value.trim();

  const priceInput = document.getElementById("shopPrice").value.trim();
  const price = priceInput === "" ? 0 : Number(priceInput);

  if (!item) {
    alert("Please enter an item name.");
    return;
  }

  if (!Number.isFinite(price) || price < 0) {
    alert("Please enter a valid price.");
    return;
  }

  try {
    console.log("SENDING SHOPPING POST REQUEST");

    const response = await fetch("/api/shopping", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Authorization": "Bearer " + sessionStorage.getItem("safeplate_token")
        },
        body: JSON.stringify({ item, price })
    });

    console.log("SHOPPING RESPONSE STATUS:", response.status);

    const result = await response.json();

    console.log("SHOPPING RESPONSE:", result);

    if (!response.ok) {
        alert(result.message || "Could not add shopping item.");
        return;
    }

    e.target.reset();

    await loadShoppingFromDatabase();
    renderAll();

    alert("Shopping item added successfully!");

  } catch (error) {
    console.error("Add shopping error:", error);
    alert("Could not connect to the server.");
  }
});

// Mark shopping item as bought
async function markBought(id) {
  try {
    const response = await fetch(`/api/shopping/${id}/bought`, {
      method: "PATCH",
      headers: {
        "Authorization": `Bearer ${localStorage.getItem("safeplate_token")}`,
        "Content-Type": "application/json"
      }
    });

    const result = await response.json();

    if (!response.ok) {
      alert(result.message || "Failed to mark as bought");
      return;
    }

    await loadShoppingFromDatabase();
    await loadInventoryFromDatabase();
    renderAll();

  } catch (error) {
    console.error(error);
    alert("Something went wrong!");
  }
}

function renderShopping() {
  const user = appState.users[currentUserKey];
  const tbody = document.getElementById("shoppingTableBody");

  tbody.innerHTML = "";
  let total = 0;

  const groupItems = appState.shoppingList.filter(
    s => s.group === user.group
  );

  groupItems.forEach(entry => {
    if (!entry.bought) total += entry.price;

    tbody.innerHTML += `
      <tr>
        <td>${entry.item}</td>
        <td>${entry.addedBy}</td>
        <td>Tk ${entry.price}</td>
        <td>
          ${entry.bought
            ? `<span class="badge badge-ok">✔ Bought & Stocked</span>`
            : `<button type="button" class="btn-small btn-primary"
                onclick="markBought(${entry.id})">Mark Bought</button>`}
        </td>
      </tr>
    `;
  });

  const membersCount = appState.shoppingMemberCount ??
    Object.values(appState.users).filter(u => u.group === user.group).length;

  const perPerson = membersCount > 0
    ? Math.round(total / membersCount)
    : total;

  document.getElementById("shoppingSplitBox").innerHTML = `
    <span>Group Total: Tk ${total}</span>
    <span>Split (${membersCount} member${membersCount > 1 ? "s" : ""}): Tk ${perPerson} / person</span>
  `;
}

// Load shopping list from MySQL
async function loadShoppingFromDatabase() {
  try {
    const response = await fetch("/api/shopping", {
      headers: {
        "Authorization": "Bearer " + sessionStorage.getItem("safeplate_token")
      }
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.message || "Failed to load shopping list.");
    }

    appState.shoppingList = result.items;
    appState.shoppingMemberCount = result.memberCount;

  } catch (error) {
    console.error("Load shopping error:", error);
    alert("Could not load shopping list from database.");
  }
}

// Load kitchen groups from MySQL

async function loadGroupsFromDatabase() {
    try {
        const response = await fetch("/api/groups", {
            headers: {
                Authorization: `Bearer ${sessionStorage.getItem("safeplate_token")}`
            }
        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.message || "Failed to load groups.");
        }

        appState.groups = result.groups.map(group => ({
            id: group.id,
            code: group.invite_code,
            name: group.group_name,
            type: group.group_type,
            memberCount: Number(group.member_count),
            members: Array.isArray(group.members)
                ? group.members.filter(Boolean)
                : typeof group.members === "string"
                    ? JSON.parse(group.members).filter(Boolean)
                    : []
        }));

        saveState();

    } catch (error) {
        console.error("Load groups error:", error);
    }
}

// Load actual registered users from MySQL
async function loadAdminUsersFromDatabase() {
    try {
        const response = await fetch("/api/admin/users", {
            headers: {
                Authorization: `Bearer ${sessionStorage.getItem("safeplate_token")}`
            }
        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.message);
        }

        appState.adminUsers = result.users;

    } catch (error) {
        console.error("Load admin users error:", error);
    }
}



// --- 5. PROFILE & GROUP CREATION ---
async function createNewGroup() {
    const name = document.getElementById("newGroupName").value.trim();
    const type = document.getElementById("newGroupType").value;

    if (!name || !type) {
        alert("Please enter group name and type.");
        return;
    }

    try {
        const response = await fetch("/api/groups", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${sessionStorage.getItem("safeplate_token")}`
            },
            body: JSON.stringify({
                groupName: name,
                groupType: type
            })
        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.message);
        }

        const user = appState.users[currentUserKey];

        user.groupId = result.group.id;
        user.group = result.group.group_name;
        user.livingType = result.group.group_type;

        saveState();

        await loadGroupsFromDatabase();
        await loadInventoryFromDatabase();
        await loadShoppingFromDatabase();

        renderAll();

        alert("Kitchen group created successfully! Invite code: " + result.group.invite_code);

    } catch (error) {
        alert(error.message);
    }
}
async function joinExistingGroup() {
    const code = document.getElementById("joinGroupCode").value.trim();

    if (!code) {
        alert("Please enter an invitation code.");
        return;
    }

    try {
        const response = await fetch("/api/groups/join", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${sessionStorage.getItem("safeplate_token")}`
            },
            body: JSON.stringify({ inviteCode: code })
        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.message);
        }

        const user = appState.users[currentUserKey];

        user.groupId = result.group.id;
        user.group = result.group.group_name;
        user.livingType = result.group.group_type;

        saveState();

        await loadGroupsFromDatabase();
        await loadInventoryFromDatabase();
        await loadShoppingFromDatabase();

        renderAll();

        alert("Joined kitchen group successfully!");

    } catch (error) {
        alert(error.message);
    }
}

function renderProfileSettings() {
  const user = appState.users[currentUserKey];
  const container = document.getElementById("profileFormContainer");
  if (!user || user.roleType === "admin") return;

  if (user.roleType === "nutritionist") {
    container.innerHTML = `
      <h3>🩺 Nutritionist Credentials & Profile</h3>
      <form id="saveProfileForm" class="stack-form" style="margin-top:12px;">
        <div class="field-group"><label>Full Name & Title</label><input type="text" id="profName" value="${user.name}" required /></div>
        <div class="field-group"><label>Clinical Specialization</label><input type="text" id="profSpecialty" value="${user.specialty || ""}" required /></div>
        <div class="field-group"><label>Registration / License ID</label><input type="text" id="profLicense" value="${user.licenseId || ""}" required /></div>
        <button type="submit" class="btn-primary">Save Nutritionist Profile</button>
      </form>
    `;
  } else {
    const activeGroupObj = appState.groups.find(g => g.name === user.group);
    const currentCode = activeGroupObj ? activeGroupObj.code : "PRIVATE";

    container.innerHTML = `
      <h3>👤 Personal & Allergy Settings</h3>
      <form id="saveProfileForm" class="stack-form" style="margin:12px 0 22px;">
        <div class="field-group"><label>Display Name</label><input type="text" id="profName" value="${user.name}" required /></div>
        <div class="field-group"><label>Food Allergy Alert</label><input type="text" id="profAllergy" value="${user.allergy}" required /></div>
        <button type="submit" class="btn-primary">Save Personal Info</button>
      </form>
      <hr style="border:none;border-top:1px solid #e5e7eb;margin:18px 0;" />
      <h3>🏠 Current Kitchen Circle: ${user.group}</h3>
      <p class="card-hint">Invite Code: <strong>${currentCode}</strong></p>
      <div class="split-grid" style="margin-top:12px;">
        <div style="background:#f9fafb;padding:14px;border-radius:8px;border:1px solid #e5e7eb;">
          <strong>Create a New Kitchen Circle</strong>
          <div class="stack-form" style="margin-top:8px;">
            <input type="text" id="newGroupName" placeholder="Circle Name (e.g., Flat 5B)" />
            <select id="newGroupType">
              <option value="Hostel / Shared Flat">Hostel / Shared Flat</option>
              <option value="Family Kitchen">Family Kitchen</option>
              <option value="Solo + Building Neighbors">Solo + Building Neighbors</option>
            </select>
            <button type="button" class="btn-small btn-share" onclick="createNewGroup()">+ Create & Get Code</button>
          </div>
        </div>
        <div style="background:#f9fafb;padding:14px;border-radius:8px;border:1px solid #e5e7eb;">
          <strong>Join via Invite Code</strong>
          <p style="font-size:0.78rem;color:#6b7280;margin:4px 0 8px;">Demo codes: SP-304H, SP-992F, SP-410B</p>
          <div class="stack-form">
            <input type="text" id="joinGroupCode" placeholder="Enter code (e.g., SP-304H)" />
            <button type="button" class="btn-small btn-primary" onclick="joinExistingGroup()">Join Circle</button>
          </div>
        </div>
      </div>
    `;
  }

  document.getElementById("saveProfileForm").addEventListener("submit", (e) => {
    e.preventDefault();
    user.name = document.getElementById("profName").value;
    if (user.roleType === "nutritionist") {
      user.specialty = document.getElementById("profSpecialty").value;
      user.licenseId = document.getElementById("profLicense").value;
    } else {
      user.allergy = document.getElementById("profAllergy").value;
    }
    saveState();
    initUserSession();
    alert("Profile updated!");
  });
}

// --- 6. ROLE-SPECIFIC DASHBOARDS ---
function renderDashboard() {
  const user = appState.users[currentUserKey];
  const box = document.getElementById("dashboardContent");
  if (!user || !box) return;

  if (user.roleType === "member") {
    const myItems = appState.inventory.filter(i => i.owner === user.name && i.status !== "taken");
    const expiring = myItems.filter(i => i.daysLeft <= 2).length;
    const availableSurplus = appState.inventory.filter(i => i.group === user.group && i.owner !== user.name && i.status === "available").length;
    const myMeals = appState.mealPlans.filter(m => m.author === user.name).length;
    const pendingShop = appState.shoppingList.filter(s => s.group === user.group && !s.bought).length;

    box.innerHTML = `
      <h2>👋 Welcome back, ${user.name}</h2>
      <p class="card-hint">Kitchen Circle: <strong>${user.group}</strong> (${user.livingType}) • Allergy Alert: <strong>${user.allergy}</strong></p>
      <div class="dash-grid">
        <div class="stat-card stat-red"><div>Expiring Soon (≤2d)</div><div class="stat-num" style="color:#b91c1c;">${expiring}</div></div>
        <div class="stat-card stat-blue"><div>Roommate Surplus</div><div class="stat-num">${availableSurplus}</div></div>
        <div class="stat-card"><div>My Meal Plans</div><div class="stat-num">${myMeals}</div></div>
        <div class="stat-card stat-amber"><div>Shopping Items Left</div><div class="stat-num">${pendingShop}</div></div>
      </div>
      <div class="card">
        <h3>⚡ Quick Actions</h3>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;">
          <button type="button" class="btn-small btn-primary" onclick="document.querySelector('[data-tab=kitchen]').click()">🧊 Open My Fridge</button>
          <button type="button" class="btn-small btn-share" onclick="document.querySelector('[data-tab=planner]').click()">🤖 Generate AI Meal Plan</button>
          <button type="button" class="btn-small btn-verify" onclick="document.querySelector('[data-tab=shopping]').click()">🛒 Group Shopping Split</button>
        </div>
      </div>
    `;
  } else if (user.roleType === "nutritionist") {
    const pendingAudits = appState.mealPlans.filter(m => m.status === "pending").length;
    const verifiedCount = appState.mealPlans.filter(m => m.status === "verified").length;
    const advisoriesCount = appState.advisories.length;

    box.innerHTML = `
      <h2>🩺 Clinical Dashboard — ${user.name}</h2>
      <p class="card-hint">${user.specialty} • License ID: <strong>${user.licenseId}</strong></p>
      <div class="dash-grid">
        <div class="stat-card stat-amber"><div>Pending Meal Audits</div><div class="stat-num" style="color:#d97706;">${pendingAudits}</div></div>
        <div class="stat-card"><div>Verified Meal Plans</div><div class="stat-num" style="color:#15803d;">${verifiedCount}</div></div>
        <div class="stat-card stat-blue"><div>Published Advisories</div><div class="stat-num">${advisoriesCount}</div></div>
      </div>
      <div class="card">
        <h3>📋 Priority Clinical Queue</h3>
        <p style="margin:8px 0;font-size:0.9rem;">You have <strong>${pendingAudits}</strong> AI meal plan(s) waiting for verification.</p>
        <button type="button" class="btn-small btn-verify" onclick="document.querySelector('[data-tab=audit]').click()">Go to Audit Queue →</button>
      </div>
    `;
  } else if (user.roleType === "admin") {
    const totalUsers = Object.keys(appState.users).length;
    const totalGroups = appState.groups.length;
    const totalMeals = appState.mealPlans.length;
    const foodSaved = appState.inventory.filter(i => i.status === "taken").length;

    box.innerHTML = `
      <h2>🛡️ Platform Admin Overview</h2>
      <p class="card-hint">Live system metrics across all kitchen circles, nutritionists, and food-saving activity.</p>
      <div class="dash-grid">
        <div class="stat-card stat-purple"><div>Total Users</div><div class="stat-num">${totalUsers}</div></div>
        <div class="stat-card stat-blue"><div>Kitchen Circles</div><div class="stat-num">${totalGroups}</div></div>
        <div class="stat-card stat-amber"><div>Total Meal Plans</div><div class="stat-num">${totalMeals}</div></div>
        <div class="stat-card"><div>Surplus Items Saved</div><div class="stat-num" style="color:#15803d;">${foodSaved}</div></div>
      </div>
      <div class="card">
        <h3>⚙️ Administrative Controls</h3>
        <button type="button" class="btn-small btn-admin" style="margin-top:8px;" onclick="document.querySelector('[data-tab=admin]').click()">Open User & Circle Management →</button>
      </div>
    `;
  }
}

// --- 7. ADMIN PANEL ---


function renderAdminPanel() {
    const usersBox = document.getElementById("adminUsersList");
    const groupsBox = document.getElementById("adminGroupsList");

    if (!usersBox || !groupsBox) return;

    // Registered users from MySQL
    const users = appState.adminUsers || [];

    usersBox.innerHTML = users.map(u => `
        <div class="item-row">
            <div>
                <strong>${u.full_name}</strong>
                <small style="color:#6b7280;">(@${u.username})</small><br/>
                <span class="badge badge-ok">${(u.role || "member").toUpperCase()}</span>
                <small style="color:#4b5563;">
                    ${u.group_name || "No Group"}
                </small>
            </div>
            ${Number(u.id) === Number(appState.users[currentUserKey]?.id)
                ? `<small style="color:#6b7280;">(You)</small>`
                : ""}
        </div>
    `).join("");

    // Kitchen circles from MySQL
    const groups = Array.isArray(appState.groups) ? appState.groups : [];

groupsBox.innerHTML = groups.map(g => `
    <div class="item-row">
        <div>
            <strong>${g.name || "Unnamed Group"}</strong> (${g.type || "N/A"})<br/>
            <small style="color:#4b5563;">
                Invite Code: <strong>${g.code || "Hidden"}</strong>
            </small><br/>
            <small style="color:#4b5563;">
                Members (${g.memberCount || 0}):
                ${(Array.isArray(g.members) ? g.members : [])
                    .map(m => typeof m === "string"
                        ? m
                        : m.full_name || m.username || "Unknown")
                    .join(", ") || "No members"}
            </small>
        </div>
        <button type="button" class="btn-small btn-danger"
            onclick="adminDeleteGroup('${g.code}')">
            Delete
        </button>
    </div>
`).join("");
}


// Restore login session using the backend
async function restoreLoginSession() {
  const token = sessionStorage.getItem("safeplate_token");

  if (!token) {
    currentUserKey = null;
    sessionStorage.removeItem("safeplate_active_user");
    return;
  }

  try {
    const response = await fetch("/api/me", {
      headers: {
        "Authorization": `Bearer ${token}`
      }
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.message || "Session expired.");
    }

    activateDatabaseUser(result.user);
    
    document.getElementById("loginScreen").style.display = "none";
    document.getElementById("appShell").style.display = "block";

    initUserSession();

    // Load inventory from MySQL
    await loadInventoryFromDatabase();
    await loadShoppingFromDatabase();
    await loadGroupsFromDatabase();

    if (appState.users[currentUserKey]?.roleType === "admin") {
    await loadAdminUsersFromDatabase();
}

    // Refresh the dashboard with database inventory
    renderAll();


  } catch (error) {
    console.error("Session restoration error:", error);

    currentUserKey = null;
    sessionStorage.removeItem("safeplate_active_user");
    sessionStorage.removeItem("safeplate_token");

    document.getElementById("appShell").style.display = "none";
    document.getElementById("loginScreen").style.display = "flex";
  }
}

restoreLoginSession();


// --- DEFAULT VERIFIED FOOD SAFETY ADVISORIES ---
function renderMemberAdvisories() {
  const container = document.getElementById("memberAdvisoriesList");
  if (!container) return;

  const defaultAdvisories = [
    {
      title: "Hidden Dairy & Whey Warning",
      category: "Allergen Safety",
      note: "Always inspect bakery biscuits and crackers for milk solids or whey powder before sharing in group kitchens.",
      author: "Dr. Rahman (Clinical Nutritionist)"
    },
    {
      title: "High Sugar Intake Guideline",
      category: "Metabolic Health",
      note: "Packaged foods exceeding 15g sugar per 100g are marked Grade C. Prefer fresh fruits or nuts for daily snacks.",
      author: "Dr. Rahman (Clinical Nutritionist)"
    },
    {
      title: "24-Hour Fridge Expiry Rule",
      category: "Food Hygiene",
      note: "Leafy greens (Spinach) and open milk cartons marked Use First must be cooked or shared within 24 hours.",
      author: "Dr. Rahman (Clinical Nutritionist)"
    }
  ];

  const hasValid = Array.isArray(appState.advisories) && appState.advisories.length > 0 && appState.advisories[0].title;
  const list = hasValid ? appState.advisories : defaultAdvisories;

  container.innerHTML = list.map(adv => `
    <div class="item-row" style="flex-direction:column;align-items:flex-start;gap:4px;">
      <div style="display:flex;justify-content:space-between;width:100%;align-items:center;">
        <strong>?? ${adv.title}</strong>
        <span class="badge badge-verified">${adv.category || "Verified"}</span>
      </div>
      <p style="font-size:0.85rem;color:#334155;">${adv.note || adv.message}</p>
      <small style="color:#64748b;">Issued by: ${adv.author || "Clinical Nutritionist"}</small>
    </div>
  `).join("");
}

renderMemberAdvisories();
function renderAdvisories() {
    renderMemberAdvisories();
}

// Render all sections based on the logged-in user's role
function renderAll() {
    const user = appState.users[currentUserKey];

    if (!user) return;

    // Render dashboard for every role
    renderDashboard();

    // Render common sections
    renderMealPlans();
    renderAdvisories();

    // Member-specific sections
    if (user.roleType === "member") {
        renderInventory();
        renderShopping();
        renderProfileSettings();
    }

    // Nutritionist-specific section
    if (user.roleType === "nutritionist") {
        renderProfileSettings();
    }

    // Admin-specific section
    if (user.roleType === "admin") {
        renderAdminPanel();
    }
}
