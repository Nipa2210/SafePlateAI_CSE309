const defaultData = {
  users: {
    member1: {
      name: "Nipa",
      username: "nipa",
      password: "1234",
      roleType: "member",
      livingType: "Hostel / Shared Flat",
      group: "Hall-2 Room 304",
      allergy: "Milk"
    },
    member2: {
      name: "Nupur",
      username: "nupur",
      password: "1234",
      roleType: "member",
      livingType: "Hostel / Shared Flat",
      group: "Hall-2 Room 304",
      allergy: "None"
    },
    family1: {
      name: "Mrs. Akter",
      username: "akter",
      password: "1234",
      roleType: "member",
      livingType: "Family Kitchen",
      group: "Akter Family Kitchen",
      allergy: "None"
    },
    solo1: {
      name: "Tanvir",
      username: "tanvir",
      password: "1234",
      roleType: "member",
      livingType: "Solo + Building Neighbors",
      group: "Banani Apt Building C",
      allergy: "Peanuts"
    },
    nutritionist: {
      name: "Dr. Rahman",
      username: "dr.rahman",
      password: "1234",
      roleType: "nutritionist",
      livingType: "Clinical Reviewer",
      group: "Clinical Audit Board",
      allergy: "None",
      specialty: "Clinical Nutrition & Food Safety",
      licenseId: "BNMC-4821"
    },
    admin1: {
      name: "System Admin",
      username: "admin",
      password: "admin123",
      roleType: "admin",
      livingType: "Administrator",
      group: "Platform Wide",
      allergy: "None"
    }
  },
  groups: [
    { code: "SP-304H", name: "Hall-2 Room 304", type: "Hostel / Shared Flat" },
    { code: "SP-992F", name: "Akter Family Kitchen", type: "Family Kitchen" },
    { code: "SP-410B", name: "Banani Apt Building C", type: "Solo + Building Neighbors" }
  ],
  inventory: [
    { id: 1, name: "Milk", qty: "1 L", owner: "Nipa", group: "Hall-2 Room 304", daysLeft: 1, status: "available", claimedBy: null },
    { id: 2, name: "Spinach", qty: "1 bunch", owner: "Nupur", group: "Hall-2 Room 304", daysLeft: 2, status: "private", claimedBy: null },
    { id: 3, name: "Rui Fish", qty: "800 g", owner: "Mrs. Akter", group: "Akter Family Kitchen", daysLeft: 1, status: "available", claimedBy: null },
    { id: 4, name: "Chicken Breast", qty: "500 g", owner: "Tanvir", group: "Banani Apt Building C", daysLeft: 1, status: "available", claimedBy: null }
  ],
  mealPlans: [
    {
      id: 101,
      author: "Nupur",
      group: "Hall-2 Room 304",
      pref: "Balanced",
      budget: 140,
      time: 20,
      dishes: "Spinach Omelette + 2 Ruti | Masoor Dal & Rice",
      steps: [
        "Prep (5 mins): Wash spinach and whisk 2 eggs with chopped onion and green chili.",
        "Cook (15 mins): Cook omelette in 1 tsp oil; serve warm with 2 ruti or steamed rice and dal."
      ],
      haveItems: ["Spinach"],
      missingItems: [],
      calories: 640,
      ingredientsRaw: "Spinach, Egg, Ruti, Masoor Dal, Rice",
      aiSafetyTip: "Reheat leftover rice once until steaming hot. Wash spinach thoroughly.",
      status: "verified",
      nutritionistNote: "Approved: Rich in iron and protein. Keep cooking oil under 2 tsp.",
      verifiedBy: "Dr. Rahman",
      reviews: [
        { id: 1, author: "Nipa", context: "Hostel / Shared Flat", rating: "⭐⭐⭐⭐⭐", text: "Cooked in 18 mins, cost only Tk 130!" }
      ]
    }
  ],
  shoppingList: [
    { id: 1, item: "Onion 1 kg", addedBy: "Nipa", group: "Hall-2 Room 304", price: 90, bought: false },
    { id: 2, item: "Masoor Dal 1 kg", addedBy: "Nupur", group: "Hall-2 Room 304", price: 140, bought: false }
  ],
  advisories: [
    { id: 1, food: "Cooked Rice", rule: "Cool quickly and refrigerate within 1 hour. Reheat steaming hot once only.", by: "Dr. Rahman" },
    { id: 2, food: "Raw Chicken / Fish", rule: "Keep below 4°C; cook within 24–48 hours or freeze immediately.", by: "Dr. Rahman" }
  ]
};

// Use a fresh storage key (safeplate_v5) so old cached data does not break login
let appState = JSON.parse(localStorage.getItem("safeplate_v5")) || defaultData;

function saveState() {
  localStorage.setItem("safeplate_v5", JSON.stringify(appState));
}