
import bcrypt from 'bcryptjs';
import db from '../db/database.js';

/* ==========================================
   CUSTOMER REGISTRATION
========================================== */

export async function register(req, res, next) {

    try {

        const body = req.body || {};

        /* Validate input types */

        if (
            typeof body.name !== 'string' ||
            typeof body.email !== 'string' ||
            typeof body.password !== 'string'
        ) {

            return res.status(400).json({

                error: 'Name, email, and password are required.'

            });
        }

        const name = body.name.trim();

        const email = body.email.trim().toLowerCase();

        const password = body.password;

        /* Full name validation */

        if (name.length < 2 || name.length > 100) {

            return res.status(400).json({

                error: 'Full name must contain 2 to 100 characters.'

            });
        }

        /* Email validation */

        const validEmail =
            /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

        if (!validEmail || email.length > 254) {

            return res.status(400).json({

                error: 'Please enter a valid email address.'

            });
        }

        /* Password validation */

        const validPassword =

            password.length >= 8 &&

            /[A-Z]/.test(password) &&

            /[a-z]/.test(password) &&

            /[0-9]/.test(password);

        if (!validPassword) {

            return res.status(400).json({

                error:
                    'Password must contain at least 8 characters, an uppercase letter, a lowercase letter, and a number.'

            });
        }

        /* bcrypt supports up to 72 password bytes */

        if (Buffer.byteLength(password, 'utf8') > 72) {

            return res.status(400).json({

                error: 'Password exceeds the supported length.'

            });
        }

        /* Check existing account */

        const existingUser = db.prepare(`

            SELECT id
            FROM users
            WHERE email = ? COLLATE NOCASE

        `).get(email);

        if (existingUser) {

            return res.status(409).json({

                error: 'An account with this email already exists.'

            });
        }

        /* Hash password before saving */

        const passwordHash = await bcrypt.hash(
            password,
            12
        );

        /*
         * Public registration is CUSTOMER ONLY.
         *
         * Never trust req.body.role.
         * A user cannot assign themselves
         * owner or staff permissions.
         */

        const result = db.prepare(`

            INSERT INTO users (
                name,
                email,
                password_hash,
                role
            )

            VALUES (?, ?, ?, 'customer')

        `).run(

            name,

            email,

            passwordHash

        );

        /* Successful registration */

        return res.status(201).json({

            message: 'Customer account created successfully.',

            user: {

                id: Number(result.lastInsertRowid),

                name,

                email,

                role: 'customer'

            }

        });

    } catch (error) {

        /*
         * Handle duplicate email even if two
         * registration requests arrive together.
         */

        if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {

            return res.status(409).json({

                error: 'An account with this email already exists.'

            });
        }

        next(error);

    }

}

/* ==========================================
   EXISTING LOGIN
========================================== */

export async function login(req, res, next) {

    try {

        const email = String(req.body.email || '')
            .trim()
            .toLowerCase();

        const password = String(
            req.body.password || ''
        );

        const user = db.prepare(`

            SELECT *
            FROM users
            WHERE email = ?

        `).get(email);

        if (
            !user ||
            !(await bcrypt.compare(
                password,
                user.password_hash
            ))
        ) {

            return res.status(401).json({

                error: 'Incorrect email or password.'

            });
        }

        // Generate a new session ID after successful login.
await new Promise((resolve, reject) => {
    req.session.regenerate(error => {
        if (error) return reject(error);
        resolve();
    });
});

req.session.user = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role
};

// Save the authenticated session before responding.
await new Promise((resolve, reject) => {
    req.session.save(error => {
        if (error) return reject(error);
        resolve();
    });
});

return res.json({
    user: req.session.user
});

    } catch (error) {

        next(error);

    }

}


// ==========================================
// DEMONSTRATION ACCOUNT LOGIN
// ==========================================

export async function demoLogin(req, res, next) {
    try {
        // Demo access must be explicitly enabled.
        if (
            process.env.ALLOW_PUBLIC_DEMO_LOGIN !== 'true' ||
            process.env.ALLOW_DEMO_SEED !== 'true'
        ) {
            return res.status(403).json({
                error: 'Demo account access is disabled.'
            });
        }

        const role = req.body?.role;

        const demoAccounts = {
            owner: 'owner01@tintala.demo',
            staff: 'staff01@tintala.demo',
            customer: 'customer01@tintala.demo'
        };

        if (!['owner', 'staff', 'customer'].includes(role)) {
            return res.status(400).json({
                error: 'Invalid demo account.'
            });
        }

        const email = demoAccounts[role];

        const password = process.env.DEMO_PASSWORD ||
            (process.env.NODE_ENV !== 'production'
                ? 'TintalaDemo123!'
                : '');

        if (!password) {
            return res.status(503).json({
                error: 'Demo accounts are not configured.'
            });
        }

        const user = db.prepare(`
            SELECT id, email, role
            FROM users
            WHERE email = ? AND role = ?
        `).get(email, role);

        if (!user) {
            return res.status(404).json({
                error: 'Demo account is unavailable.'
            });
        }

        // Reuse the existing authentication function.
        // Password verification and session regeneration
        // remain part of the normal login process.
        req.body = {
            email,
            password
        };

        return await login(req, res, next);

    } catch (error) {
        next(error);
    }
}


/* ==========================================
   EXISTING LOGOUT
========================================== */

export function logout(req, res, next) {

    req.session.destroy(error => {

        if (error) {
            return next(error);
        }

        res.clearCookie('tintala.sid', {
            path: '/',
            httpOnly: true,
            sameSite: 'lax',
            secure: process.env.NODE_ENV === 'production'
        });

        return res.json({
            message: 'You have been logged out.'
        });

    });

}
