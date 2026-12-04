
require("dotenv").config();

const bcrypt = require("bcryptjs");
const db = require("./db");

// Demo kitchen groups
const groups = [
    {
        name: "Hall-2 Room 304",
        code: "SP-304H"
    },
    {
        name: "Akter Family Kitchen",
        code: "SP-992F"
    },
    {
        name: "Banani Apt Building C",
        code: "SP-410B"
    }
];

// Existing demo accounts
const users = [
    {
        name: "Nipa",
        username: "nipa",
        password: "1234",
        role: "member",
        living: "Hostel / Shared Flat",
        allergy: "Milk",
        groupCode: "SP-304H"
    },
    {
        name: "Nupur",
        username: "nupur",
        password: "1234",
        role: "member",
        living: "Hostel / Shared Flat",
        allergy: "None",
        groupCode: "SP-304H"
    },
    {
        name: "Mrs. Akter",
        username: "akter",
        password: "1234",
        role: "member",
        living: "Family Kitchen",
        allergy: "None",
        groupCode: "SP-992F"
    },
    {
        name: "Tanvir",
        username: "tanvir",
        password: "1234",
        role: "member",
        living: "Solo + Building Neighbors",
        allergy: "Peanuts",
        groupCode: "SP-410B"
    },
    {
        name: "Dr. Rahman",
        username: "dr.rahman",
        password: "1234",
        role: "nutritionist",
        living: "Clinical Reviewer",
        allergy: "None",
        groupCode: null
    },
    {
        name: "System Admin",
        username: "admin",
        password: "admin123",
        role: "admin",
        living: "Administrator",
        allergy: "None",
        groupCode: null
    }
];

async function seedDatabase() {
    try {
        // Insert kitchen groups first
        for (const group of groups) {
            await db.execute(
                `INSERT INTO kitchen_groups (group_name, invite_code)
                 VALUES (?, ?)
                 ON DUPLICATE KEY UPDATE group_name = VALUES(group_name)`,
                [group.name, group.code]
            );
        }

        console.log("Kitchen groups inserted.");

        // Insert demo users
        for (const user of users) {
            const [existing] = await db.execute(
                "SELECT id FROM users WHERE username = ?",
                [user.username]
            );

            if (existing.length > 0) {
                console.log(`Skipped existing user: ${user.username}`);
                continue;
            }

            let groupId = null;

            if (user.groupCode) {
                const [groupRows] = await db.execute(
                    "SELECT id FROM kitchen_groups WHERE invite_code = ?",
                    [user.groupCode]
                );

                if (groupRows.length > 0) {
                    groupId = groupRows[0].id;
                }
            }

            const hashedPassword = await bcrypt.hash(user.password, 10);

            await db.execute(
                `INSERT INTO users
                 (full_name, username, password_hash, role,
                  living_setup, allergy_alert, group_id)
                 VALUES (?, ?, ?, ?, ?, ?, ?)`,
                [
                    user.name,
                    user.username,
                    hashedPassword,
                    user.role,
                    user.living,
                    user.allergy,
                    groupId
                ]
            );

            console.log(`Inserted user: ${user.username}`);
        }

        console.log("Demo data migration completed.");

    } catch (error) {
        console.error("Seed error:", error.message);
    } finally {
        await db.end();
    }
}

seedDatabase();
