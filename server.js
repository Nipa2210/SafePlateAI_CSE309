
// Load environment variables
require("dotenv").config();
console.log("SAFEPLATE SERVER FILE IS RUNNING");

// Import required packages
const express = require("express");
const cors = require("cors");
const path = require("path");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const db = require("./db");

// Initialize Express application
const app = express();
const PORT = process.env.PORT || 3000;

// Temporary server-side sessions for this local prototype
const sessions = new Map();

// Middleware
app.use(cors());
app.use(express.json({ limit: "10kb" }));
app.use(express.static(path.join(__dirname, "public")));

// Convert database user into frontend-compatible format
function formatUser(user) {
    return {
        id: user.id,
        name: user.full_name,
        username: user.username,
        roleType: user.role,
        livingType: user.living_setup || "",
        allergy: user.allergy_alert || "None",
        groupId: user.group_id,
        group: user.group_name || "Personal Kitchen"
    };
}

// Create a session token
function createSession(userId) {
    const token = crypto.randomBytes(32).toString("hex");
    sessions.set(token, userId);
    return token;
}

// Authentication middleware
async function authenticate(req, res, next) {
    try {
        const token = req.headers.authorization?.replace("Bearer ", "");

        if (!token || !sessions.has(token)) {
            return res.status(401).json({
                success: false,
                message: "Please log in again."
            });
        }

        const userId = sessions.get(token);

        const [rows] = await db.execute(
            `SELECT u.id, u.full_name, u.username, u.role,
                    u.living_setup, u.allergy_alert, u.group_id,
                    g.group_name
             FROM users u
             LEFT JOIN kitchen_groups g ON u.group_id = g.id
             WHERE u.id = ?`,
            [userId]
        );

        if (rows.length === 0) {
            sessions.delete(token);
            return res.status(401).json({
                success: false,
                message: "User account not found."
            });
        }

        req.user = rows[0];
        req.token = token;
        next();

    } catch (error) {
        console.error("Authentication error:", error.message);
        res.status(500).json({
            success: false,
            message: "Authentication failed."
        });
    }
}

// Test database connection
app.get("/api/health", async (req, res) => {
    try {
        const [result] = await db.execute("SELECT 1 AS connected");

        res.json({
            success: true,
            message: "SafePlate AI server and database connected!",
            database: result[0].connected
        });

    } catch (error) {
        console.error("Database error:", error.message);
        res.status(500).json({
            success: false,
            message: "Database connection failed."
        });
    }
});

// USER REGISTRATION
app.post("/api/register", async (req, res) => {
    const {
        name,
        username,
        password,
        livingType,
        allergy,
        inviteCode
    } = req.body;

    if (!name || !username || !password || !livingType) {
        return res.status(400).json({
            success: false,
            message: "Please fill in all required fields."
        });
    }

    const cleanName = String(name).trim();
    const cleanUsername = String(username).trim().toLowerCase();
    const cleanPassword = String(password);
    const cleanLiving = String(livingType).trim();
    const cleanAllergy = String(allergy || "None").trim();
    const cleanInvite = String(inviteCode || "").trim().toUpperCase();

    if (cleanName.length < 2 || cleanUsername.length < 3 ||
        cleanUsername.length > 50 || cleanPassword.length < 4 ||
        cleanPassword.length > 72) {
        return res.status(400).json({
            success: false,
            message: "Please check your name, username, or password length."
        });
    }

    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        // Check whether username already exists
        const [existing] = await connection.execute(
            "SELECT id FROM users WHERE username = ?",
            [cleanUsername]
        );

        if (existing.length > 0) {
            await connection.rollback();
            return res.status(409).json({
                success: false,
                message: "That username is already taken."
            });
        }

        let groupId;

        if (cleanInvite) {
            // Join an existing kitchen group
            const [groups] = await connection.execute(
                "SELECT id FROM kitchen_groups WHERE invite_code = ?",
                [cleanInvite]
            );

            if (groups.length === 0) {
                await connection.rollback();
                return res.status(400).json({
                    success: false,
                    message: "Invalid invitation code."
                });
            }

            groupId = groups[0].id;

        } else {
            // Create a personal kitchen group
            const generatedCode =
                "SP-" + crypto.randomBytes(4).toString("hex").toUpperCase();

            const [groupResult] = await connection.execute(
                `INSERT INTO kitchen_groups (group_name, invite_code)
                 VALUES (?, ?)`,
                [`${cleanName}'s Personal Kitchen`, generatedCode]
            );

            groupId = groupResult.insertId;
        }

        // Hash password before storing it
        const passwordHash = await bcrypt.hash(cleanPassword, 10);

        const [userResult] = await connection.execute(
            `INSERT INTO users
             (full_name, username, password_hash, role,
              living_setup, allergy_alert, group_id)
             VALUES (?, ?, ?, 'member', ?, ?, ?)`,
            [
                cleanName,
                cleanUsername,
                passwordHash,
                cleanLiving,
                cleanAllergy,
                groupId
            ]
        );

        await connection.commit();
        console.log("Registered User ID:", userResult.insertId);
        console.log("Registered Username:", cleanUsername);

        // Retrieve newly created user
        const [newUsers] = await db.execute(
            `SELECT u.id, u.full_name, u.username, u.role,
                    u.living_setup, u.allergy_alert, u.group_id,
                    g.group_name
             FROM users u
             LEFT JOIN kitchen_groups g ON u.group_id = g.id
             WHERE u.id = ?`,
            [userResult.insertId]
        );

        const user = formatUser(newUsers[0]);
        const token = createSession(user.id);

        res.status(201).json({
            success: true,
            message: "Registration successful!",
            token,
            user
        });

    } catch (error) {
        await connection.rollback();
        console.error("Registration error:", error.message);

        res.status(500).json({
            success: false,
            message: "Registration failed."
        });

    } finally {
        connection.release();
    }
});

// USER LOGIN
app.post("/api/login", async (req, res) => {
    try {
        const username = String(req.body.username || "")
            .trim().toLowerCase();
        const password = String(req.body.password || "");

        if (!username || !password) {
            return res.status(400).json({
                success: false,
                message: "Enter your username and password."
            });
        }

        const [rows] = await db.execute(
            `SELECT u.id, u.full_name, u.username, u.password_hash,
                    u.role, u.living_setup, u.allergy_alert, u.group_id,
                    g.group_name
             FROM users u
             LEFT JOIN kitchen_groups g ON u.group_id = g.id
             WHERE u.username = ?`,
            [username]
        );

        if (rows.length === 0) {
            return res.status(401).json({
                success: false,
                message: "Invalid username or password."
            });
        }

        const userRecord = rows[0];

        const passwordMatch = await bcrypt.compare(
            password,
            userRecord.password_hash
        );

        if (!passwordMatch) {
            return res.status(401).json({
                success: false,
                message: "Invalid username or password."
            });
        }

        const user = formatUser(userRecord);
        const token = createSession(user.id);

        res.json({
            success: true,
            message: "Login successful!",
            token,
            user
        });

    } catch (error) {
        console.error("Login error:", error.message);
        res.status(500).json({
            success: false,
            message: "Login failed."
        });
    }
});

// RESTORE LOGGED-IN USER
app.get("/api/me", authenticate, (req, res) => {
    res.json({
        success: true,
        user: formatUser(req.user)
    });
});

// USER LOGOUT
app.post("/api/logout", (req, res) => {
    const token = req.headers.authorization?.replace("Bearer ", "");

    if (token) {
        sessions.delete(token);
    }

    res.json({
        success: true,
        message: "Logged out successfully."
    });
});


// ==========================================
// INVENTORY API - ADD AND DISPLAY ITEMS
// ==========================================

// Get inventory items from the logged-in user's kitchen group
app.get("/api/inventory", authenticate, async (req, res) => {
  try {
    const [rows] = await db.execute(
      `SELECT 
          i.id,
          i.user_id,
          i.group_id,
          i.item_name,
          i.quantity,
          i.days_left,
          i.status,
          i.claimed_by,
          owner.full_name AS owner_name,
          claimer.full_name AS claimed_by_name,
          g.group_name
       FROM inventory i
       JOIN users owner ON i.user_id = owner.id
       LEFT JOIN users claimer ON i.claimed_by = claimer.id
       LEFT JOIN kitchen_groups g ON i.group_id = g.id
       WHERE i.group_id = ?
       ORDER BY i.id DESC`,
      [req.user.group_id]
    );

    const items = rows.map(item => ({
      id: item.id,
      name: item.item_name,
      qty: item.quantity,
      owner: item.owner_name,
      group: item.group_name,
      daysLeft: item.days_left,
      status: item.status,
      claimedBy: item.claimed_by_name,
      ownerId: item.user_id,
      claimedById: item.claimed_by
    }));

    res.json({ success: true, items });

  } catch (error) {
    console.error("Get inventory error:", error.message);
    res.status(500).json({
      success: false,
      message: "Could not load inventory."
    });
  }
});


// Add a new inventory item
app.post("/api/inventory", authenticate, async (req, res) => {
  try {
    const { name, qty, daysLeft } = req.body;

    if (!name || !qty || daysLeft === undefined) {
      return res.status(400).json({
        success: false,
        message: "Please provide all inventory details."
      });
    }

    const [result] = await db.execute(
      `INSERT INTO inventory
       (user_id, group_id, item_name, quantity, days_left, is_shared, status)
       VALUES (?, ?, ?, ?, ?, 0, 'private')`,
      [
        req.user.id,
        req.user.group_id,
        name.trim(),
        String(qty).trim(),
        Number(daysLeft)
      ]
    );

    res.status(201).json({
      success: true,
      message: "Inventory item added successfully.",
      itemId: result.insertId
    });

  } catch (error) {
    console.error("Add inventory error:", error.message);
    res.status(500).json({
      success: false,
      message: "Could not add inventory item."
    });
  }
});

app.patch("/api/inventory/:id/share", authenticate, async (req, res) => {
  try {
    const { id } = req.params;

    const [result] = await db.execute(
      `UPDATE inventory
       SET status = 'available', is_shared = 1
       WHERE id = ? AND user_id = ? AND status = 'private'`,
      [id, req.user.id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: "Item not found or cannot be shared."
      });
    }

    res.json({ success: true, message: "Item shared successfully." });

  } catch (error) {
    console.error("Share inventory error:", error.message);
    res.status(500).json({ success: false, message: "Could not share item." });
  }
});

app.patch("/api/inventory/:id/unshare", authenticate, async (req, res) => {
  try {
    const { id } = req.params;

    const [result] = await db.execute(
      `UPDATE inventory
       SET status = 'private', is_shared = 0, claimed_by = NULL
       WHERE id = ? AND user_id = ? AND status = 'available'`,
      [id, req.user.id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: "Item not found or cannot be unshared."
      });
    }

    res.json({ success: true, message: "Item unshared successfully." });

  } catch (error) {
    console.error("Unshare inventory error:", error.message);
    res.status(500).json({ success: false, message: "Could not unshare item." });
  }
});

// Claim an available surplus item
app.patch("/api/inventory/:id/claim", authenticate, async (req, res) => {
  try {
    const [result] = await db.execute(
      `UPDATE inventory
       SET status = 'claimed', claimed_by = ?
       WHERE id = ? AND group_id = ? AND status = 'available'`,
      [req.user.id, req.params.id, req.user.group_id]
    );

    if (result.affectedRows === 0) {
      return res.status(400).json({
        success: false,
        message: "This item is no longer available to claim."
      });
    }

    res.json({ success: true, message: "Item claimed successfully." });
  } catch (error) {
    console.error("Claim inventory error:", error);
    res.status(500).json({ success: false, message: "Could not claim item." });
  }
});


// Release a claimed item
app.patch("/api/inventory/:id/release", authenticate, async (req, res) => {
  try {
    const [result] = await db.execute(
      `UPDATE inventory
       SET status = 'available', claimed_by = NULL
       WHERE id = ? AND group_id = ? AND status = 'claimed'
       AND (claimed_by = ? OR user_id = ?)`,
      [req.params.id, req.user.group_id, req.user.id, req.user.id]
    );

    if (result.affectedRows === 0) {
      return res.status(400).json({
        success: false,
        message: "You cannot release this item."
      });
    }

    res.json({ success: true, message: "Item released successfully." });
  } catch (error) {
    console.error("Release inventory error:", error);
    res.status(500).json({ success: false, message: "Could not release item." });
  }
});

// Mark a claimed item as taken
app.patch("/api/inventory/:id/taken", authenticate, async (req, res) => {
  try {
    const [result] = await db.execute(
      `UPDATE inventory
       SET status = 'taken'
       WHERE id = ? AND group_id = ?
       AND status = 'claimed' AND claimed_by = ?`,
      [req.params.id, req.user.group_id, req.user.id]
    );

    if (result.affectedRows === 0) {
      return res.status(400).json({
        success: false,
        message: "You cannot mark this item as taken."
      });
    }

    res.json({ success: true, message: "Item marked as taken." });
  } catch (error) {
    console.error("Mark taken error:", error);
    res.status(500).json({
      success: false,
      message: "Could not update item."
    });
  }
});


// Delete an inventory item owned by the logged-in user
app.delete("/api/inventory/:id", authenticate, async (req, res) => {
  try {
    const [result] = await db.execute(
      `DELETE FROM inventory
       WHERE id = ? AND user_id = ?`,
      [req.params.id, req.user.id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: "Item not found or you cannot delete it."
      });
    }

    res.json({ success: true, message: "Item deleted successfully." });
  } catch (error) {
    console.error("Delete inventory error:", error);
    res.status(500).json({
      success: false,
      message: "Could not delete item."
    });
  }
});

// Load shopping list for the logged-in user's group
// Load shopping list
app.get("/api/shopping", authenticate, async (req, res) => {
  try {
    if (!req.user.group_id) {
      return res.json({ success: true, items: [], memberCount: 0 });
    }

    const [rows] = await db.execute(
      `SELECT
        s.id,
        s.item_name,
        s.estimated_price,
        s.is_bought,
        u.full_name AS added_by,
        g.group_name
       FROM shopping_list s
       JOIN users u ON s.user_id = u.id
       JOIN kitchen_groups g ON s.group_id = g.id
       WHERE s.group_id = ?
       ORDER BY s.id DESC`,
      [req.user.group_id]
    );

    const [countRows] = await db.execute(
      "SELECT COUNT(*) AS member_count FROM users WHERE group_id = ?",
      [req.user.group_id]
    );

    const items = rows.map(item => ({
      id: item.id,
      item: item.item_name,
      addedBy: item.added_by,
      group: item.group_name,
      price: Number(item.estimated_price) || 0,
      bought: Boolean(item.is_bought)
    }));

    res.json({
      success: true,
      items,
      memberCount: countRows[0].member_count
    });

  } catch (error) {
    console.error("Load shopping list error:", error);
    res.status(500).json({
      success: false,
      message: "Could not load shopping list."
    });
  }
});

// Add a shopping list item
app.post("/api/shopping", authenticate, async (req, res) => {
    console.log("SHOPPING POST ROUTE REACHED");
  try {
    const { item, price } = req.body;

    const itemName = String(item || "").trim();
    const itemPrice = price === null || price === undefined || price === ""
      ? 0
      : Number(price);

    if (!itemName || !Number.isFinite(itemPrice) || itemPrice < 0) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid item and price."
      });
    }

    if (!req.user.group_id) {
      return res.status(400).json({
        success: false,
        message: "You must belong to a kitchen group."
      });
    }

    const [result] = await db.execute(
      `INSERT INTO shopping_list
       (group_id, user_id, item_name, estimated_price, is_bought)
       VALUES (?, ?, ?, ?, 0)`,
      [req.user.group_id, req.user.id, itemName, itemPrice]
    );

    console.log("SHOPPING ITEM INSERTED:", {
      id: result.insertId,
      groupId: req.user.group_id,
      userId: req.user.id,
      item: itemName
    });

    res.status(201).json({
      success: true,
      message: "Shopping item added successfully.",
      itemId: result.insertId
    });

  } catch (error) {
    console.error("Add shopping item error:", error);

    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});


// Mark an item as bought and add it to inventory
app.patch("/api/shopping/:id/bought", authenticate, async (req, res) => {
  let connection;

  try {
    connection = await db.getConnection();
    await connection.beginTransaction();

    const [items] = await connection.execute(
      `SELECT id, item_name, is_bought
       FROM shopping_list
       WHERE id = ? AND group_id = ?
       FOR UPDATE`,
      [req.params.id, req.user.group_id]
    );

    if (items.length === 0 || items[0].is_bought) {
      await connection.rollback();

      return res.status(400).json({
        success: false,
        message: "Item not found or already bought."
      });
    }

    const item = items[0];

    await connection.execute(
      "UPDATE shopping_list SET is_bought = 1 WHERE id = ?",
      [item.id]
    );

    await connection.execute(
      `INSERT INTO inventory
       (user_id, group_id, item_name, quantity, days_left, is_shared, status)
       VALUES (?, ?, ?, '1 pack', 5, 1, 'available')`,
      [req.user.id, req.user.group_id, item.item_name]
    );

    await connection.commit();

    res.json({
      success: true,
      message: "Item bought and added to inventory."
    });

  } catch (error) {
    if (connection) await connection.rollback();

    console.error("Mark bought error:", error);
    res.status(500).json({
      success: false,
      message: "Could not mark item as bought."
    });

  } finally {
    if (connection) connection.release();
  }
});

// ==========================================
// KITCHEN GROUP API
// ==========================================

// Get all kitchen groups (Admin)
// Get kitchen groups

app.get("/api/groups", authenticate, async (req, res) => {
    try {
        // Fetch all kitchen groups
        const [groups] = await db.execute(
            `SELECT
                g.id,
                g.group_name,
                g.group_type,
                CASE
                    WHEN ? = 'admin' OR g.id = ?
                    THEN g.invite_code
                    ELSE NULL
                END AS invite_code,
                COUNT(u.id) AS member_count
             FROM kitchen_groups g
             LEFT JOIN users u ON g.id = u.group_id
             GROUP BY g.id, g.group_name, g.group_type, g.invite_code
             ORDER BY g.id ASC`,
            [req.user.role, req.user.group_id]
        );

        // Fetch all group members
        const [members] = await db.execute(
            `SELECT id, full_name, username, group_id
             FROM users
             WHERE group_id IS NOT NULL
             ORDER BY id ASC`
        );

        // Attach members to their respective groups
        const formattedGroups = groups.map(group => {
            const groupMembers = members
                .filter(member =>
                    Number(member.group_id) === Number(group.id)
                )
                .map(member => ({
                    id: member.id,
                    full_name: member.full_name,
                    username: member.username
                }));

            return {
                ...group,
                member_count: Number(group.member_count),
                members: groupMembers
            };
        });

        res.json({
            success: true,
            groups: formattedGroups
        });

    } catch (error) {
        console.error("Load groups error:", error);
        res.status(500).json({
            success: false,
            message: "Could not load groups."
        });
    }
});


// Create a new kitchen group
app.post("/api/groups", authenticate, async (req, res) => {
    const connection = await db.getConnection();

    try {
        const groupName = String(req.body.groupName || "").trim();
        const groupType = String(req.body.groupType || "").trim();

        if (!groupName || !groupType) {
            return res.status(400).json({
                success: false,
                message: "Enter group name and type."
            });
        }

        await connection.beginTransaction();

        const inviteCode =
            "SP-" + crypto.randomBytes(4).toString("hex").toUpperCase();

        const [result] = await connection.execute(
            `INSERT INTO kitchen_groups
             (group_name, group_type, invite_code)
             VALUES (?, ?, ?)`,
            [groupName, groupType, inviteCode]
        );

        await connection.execute(
            "UPDATE users SET group_id = ?, living_setup = ? WHERE id = ?",
            [result.insertId, groupType, req.user.id]
        );

        await connection.commit();

        res.status(201).json({
            success: true,
            message: "Kitchen group created successfully.",
            group: {
                id: result.insertId,
                group_name: groupName,
                group_type: groupType,
                invite_code: inviteCode
            }
        });

    } catch (error) {
        await connection.rollback();
        console.error("Create group error:", error);

        res.status(500).json({
            success: false,
            message: "Could not create kitchen group."
        });

    } finally {
        connection.release();
    }
});

// Join an existing kitchen group
app.post("/api/groups/join", authenticate, async (req, res) => {
    let connection;
    console.log("AISHU JOIN ROUTE REACHED");

    try {
        const inviteCode = String(req.body.inviteCode || "")
            .trim()
            .toUpperCase();

        if (!inviteCode) {
            return res.status(400).json({
                success: false,
                message: "Enter an invitation code."
            });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();

        // Find the group using its invitation code
        const [groups] = await connection.execute(
            `SELECT id, group_name, group_type, invite_code
             FROM kitchen_groups
             WHERE invite_code = ?`,
            [inviteCode]
        );

        if (groups.length === 0) {
            await connection.rollback();

            return res.status(404).json({
                success: false,
                message: "Invalid invitation code."
            });
        }

        const group = groups[0];

        // Update the logged-in user's group in MySQL
        await connection.execute(
            `UPDATE users
             SET group_id = ?, living_setup = ?
             WHERE id = ?`,
            [group.id, group.group_type, req.user.id]
        );

        // Verify that the database now contains the correct group ID
        const [updatedUsers] = await connection.execute(
            `SELECT id, full_name, username, group_id
             FROM users
             WHERE id = ?`,
            [req.user.id]
        );

        if (
            updatedUsers.length === 0 ||
            Number(updatedUsers[0].group_id) !== Number(group.id)
        ) {
            throw new Error("Database group membership update failed.");
        }

        await connection.commit();

        console.log("GROUP MEMBERSHIP UPDATED:", {
            userId: updatedUsers[0].id,
            username: updatedUsers[0].username,
            groupId: updatedUsers[0].group_id,
            groupName: group.group_name
        });

        res.json({
            success: true,
            message: "Joined kitchen group successfully.",
            group
        });

    } catch (error) {
        if (connection) await connection.rollback();

        console.error("Join group error:", error);

        res.status(500).json({
            success: false,
            message: "Could not update group membership."
        });

    } finally {
        if (connection) connection.release();
    }
});

// Delete an empty kitchen group (Admin)
app.delete("/api/groups/:id", authenticate, async (req, res) => {
    try {
        if (req.user.role !== "admin") {
            return res.status(403).json({
                success: false,
                message: "Admin access required."
            });
        }

        const groupId = req.params.id;

        const [members] = await db.execute(
            "SELECT COUNT(*) AS total FROM users WHERE group_id = ?",
            [groupId]
        );

        if (members[0].total > 0) {
            return res.status(400).json({
                success: false,
                message: "Cannot delete a group that has members."
            });
        }

        const [result] = await db.execute(
            "DELETE FROM kitchen_groups WHERE id = ?",
            [groupId]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: "Group not found."
            });
        }

        res.json({
            success: true,
            message: "Kitchen group deleted successfully."
        });

    } catch (error) {
        console.error("Delete group error:", error);
        res.status(500).json({
            success: false,
            message: "Could not delete kitchen group."
        });
    }
});


// Get all registered users for Admin Panel
app.get("/api/admin/users", authenticate, async (req, res) => {
    try {
        if (req.user.role !== "admin") {
            return res.status(403).json({
                success: false,
                message: "Admin access required."
            });
        }

        const [users] = await db.execute(
            `SELECT
                u.id,
                u.full_name,
                u.username,
                u.role,
                u.group_id,
                u.living_setup,
                g.group_name
             FROM users u
             LEFT JOIN kitchen_groups g ON u.group_id = g.id
             ORDER BY u.id ASC`
        );

        res.json({ success: true, users });

    } catch (error) {
        console.error("Load admin users error:", error);
        res.status(500).json({
            success: false,
            message: "Could not load registered users."
        });
    }
});


// Start server
app.listen(PORT, () => {
    console.log(`SafePlate AI server running at http://localhost:${PORT}`);
});
