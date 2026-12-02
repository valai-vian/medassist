// ==============================================================================
// MEDASSIST — BACKEND APPLICATION SERVER (NODE.JS)
// Designed and Implemented by: Antigravity (Advanced AI Coding Assistant)
// Description: Node.js Express and MongoDB Atlas backend with multi-user
//              partitioning, secure SHA-256 salted password hashing,
//              session management, and static file serving.
// ==============================================================================

const express = require('express');
const cookieParser = require('cookie-parser');
const path = require('path');
const crypto = require('crypto');
const dns = require('dns');
const { MongoClient } = require('mongodb');
require('dotenv').config();

// Fallback to Google DNS to bypass local ISP DNS resolution failures for Atlas SRV records
try {
    dns.setServers(['8.8.8.8', '8.8.4.4']);
} catch (e) {
    console.warn('Could not set custom DNS servers, using system default.');
}

const app = express();

// Middlewares
app.use(express.json());
app.use(cookieParser());

// Enable CORS if needed (for credentials)
app.use((req, res, next) => {
    res.header('Access-Control-Allow-Origin', req.headers.origin || '*');
    res.header('Access-Control-Allow-Credentials', 'true');
    res.header('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization');
    if (req.method === 'OPTIONS') {
        return res.sendStatus(200);
    }
    next();
});

// Database configurations
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/medassist';
const client = new MongoClient(MONGODB_URI);
let db;

// Helper to hash passwords matching Python salted SHA-256
function hashPassword(password, salt) {
    if (!salt) {
        salt = crypto.randomUUID().replace(/-/g, '');
    }
    const hash = crypto.createHash('sha256').update(password + salt).digest('hex');
    return { hash, salt };
}

// Connect to MongoDB & Initialize indices
async function connectDB() {
    console.log(`Connecting to MongoDB at: ${MONGODB_URI.split('@').pop()}`); // Hide credentials in log
    await client.connect();
    db = client.db('medassist');
    console.log('Connected to MongoDB successfully.');
    
    // Ensure index definitions
    await db.collection('users').createIndex({ email: 1 }, { unique: true });
    await db.collection('sessions').createIndex({ session_id: 1 }, { unique: true });
    await db.collection('medications').createIndex({ user_email: 1 });
    await db.collection('history').createIndex({ user_email: 1 });
    await db.collection('caregivers').createIndex({ user_email: 1 });
    await db.collection('settings').createIndex({ user_email: 1 }, { unique: true });

    // Pre-register default and requested accounts dynamically if they do not exist
    const accounts = [
        { email: 'tce@gmail.com', pass: 'tceit', name: 'TCE User', age: 25, phone: '+91 98765 43210' },
        { email: 'user@email.com', pass: 'password123', name: 'John Doe', age: 45, phone: '+91 98765 11111' },
        { email: 'guest@medassist.local', pass: 'guest_pass_auto', name: 'Guest User', age: 30, phone: '+91 98765 00000' }
    ];

    for (const acc of accounts) {
        try {
            const userExist = await db.collection('users').findOne({ email: acc.email });
            if (!userExist) {
                const { hash, salt } = hashPassword(acc.pass);
                await db.collection('users').insertOne({
                    email: acc.email,
                    password_hash: hash,
                    salt,
                    name: acc.name,
                    age: acc.age,
                    phone: acc.phone
                });
                await seedUserData(acc.email, acc.name, acc.age, acc.phone);
            }
        } catch (e) {
            console.error(`Error pre-registering ${acc.email}:`, e.message);
        }
    }
}

// Seed default data specifically for a user email
async function seedUserData(email, name, age, phone) {
    // Check if this user already has medications
    const medsCount = await db.collection('medications').countDocuments({ user_email: email });
    if (medsCount === 0) {
        const defaultMeds = [
            {
                id: 1,
                name: 'Metformin',
                dosage: '500mg',
                form: 'Tablet',
                frequency: 2,
                times: ['08:00', '20:00'],
                start: '2026-06-01',
                end: '2026-12-31',
                food: 'with',
                color: '#5B7898',
                notes: 'Take with meals to reduce stomach upset',
                supply: 45,
                refill: 7,
                active: true,
                user_email: email
            },
            {
                id: 2,
                name: 'Amlodipine',
                dosage: '5mg',
                form: 'Tablet',
                frequency: 1,
                times: ['09:00'],
                start: '2026-06-01',
                end: '2026-12-31',
                food: 'after',
                color: '#588157',
                notes: 'Blood pressure medication',
                supply: 20,
                refill: 7,
                active: true,
                user_email: email
            },
            {
                id: 3,
                name: 'Vitamin D3',
                dosage: '1000IU',
                form: 'Capsule',
                frequency: 1,
                times: ['07:00'],
                start: '2026-06-01',
                end: '',
                food: 'with',
                color: '#D0A96B',
                notes: 'Take with breakfast',
                supply: 60,
                refill: 10,
                active: true,
                user_email: email
            },
            {
                id: 4,
                name: 'Omeprazole',
                dosage: '20mg',
                form: 'Capsule',
                frequency: 1,
                times: ['07:30'],
                start: '2026-06-01',
                end: '2026-09-30',
                food: 'before',
                color: '#6D5B80',
                notes: 'Take 30 mins before breakfast',
                supply: 8,
                refill: 7,
                active: true,
                user_email: email
            }
        ];
        await db.collection('medications').insertMany(defaultMeds);
    }

    // Check caregivers
    const caregiversCount = await db.collection('caregivers').countDocuments({ user_email: email });
    if (caregiversCount === 0) {
        const defaultCaregivers = [
            {
                id: 1,
                name: 'Priya Doe',
                relation: 'Spouse',
                email: 'priya@email.com',
                phone: '+91 98765 11111',
                notify: true,
                user_email: email
            },
            {
                id: 2,
                name: 'Dr. Rajesh Kumar',
                relation: 'Doctor',
                email: 'dr.rajesh@hospital.com',
                phone: '+91 98765 22222',
                notify: false,
                user_email: email
            }
        ];
        await db.collection('caregivers').insertMany(defaultCaregivers);
    }

    // Check settings
    const settingsCount = await db.collection('settings').countDocuments({ user_email: email });
    if (settingsCount === 0) {
        const defaultSettings = {
            user_email: email,
            name: name,
            age: age,
            email: email,
            phone: phone,
            pushNotif: true,
            emailAlerts: false,
            missedAlerts: true,
            refillReminders: true,
            darkMode: false,
            fontSize: 'normal'
        };
        await db.collection('settings').insertOne(defaultSettings);
    }
}

// Authentication Middleware
async function requireAuth(req, res, next) {
    const sessionId = req.cookies.session_id;
    if (!sessionId) {
        return res.status(401).json({ detail: 'Unauthorized' });
    }
    try {
        const session = await db.collection('sessions').findOne({ session_id: sessionId });
        if (!session) {
            return res.status(401).json({ detail: 'Unauthorized' });
        }
        req.user_email = session.user_email;
        next();
    } catch (e) {
        return res.status(500).json({ detail: `Auth lookup error: ${e.message}` });
    }
}

// ================= AUTHENTICATION ENDPOINTS =================

app.post('/api/auth/register', async (req, res) => {
    const { email, password, name, age, phone } = req.body;
    if (!email || !password || !name || age === undefined || !phone) {
        return res.status(400).json({ detail: 'Missing registration fields.' });
    }

    try {
        const existing = await db.collection('users').findOne({ email });
        if (existing) {
            return res.status(400).json({ detail: 'Email is already registered.' });
        }

        const { hash, salt } = hashPassword(password);
        
        await db.collection('users').insertOne({
            email,
            password_hash: hash,
            salt,
            name,
            age,
            phone
        });

        const sessionId = crypto.randomUUID().replace(/-/g, '');
        await db.collection('sessions').insertOne({
            session_id: sessionId,
            user_email: email,
            created_at: new Date()
        });

        await seedUserData(email, name, age, phone);

        res.cookie('session_id', sessionId, {
            httpOnly: true,
            maxAge: 1000 * 86400 * 30, // 30 days
            path: '/'
        });
        return res.json({ status: 'success', message: 'User registered successfully' });

    } catch (e) {
        return res.status(500).json({ detail: `Registration error: ${e.message}` });
    }
});

app.post('/api/auth/login', async (req, res) => {
    const { email, password } = req.body;
    if (!email || !password) {
        return res.status(400).json({ detail: 'Missing email or password.' });
    }

    try {
        const user = await db.collection('users').findOne({ email });
        if (!user) {
            return res.status(401).json({ detail: 'Incorrect email or password.' });
        }

        const { hash } = hashPassword(password, user.salt);
        if (hash !== user.password_hash) {
            return res.status(401).json({ detail: 'Incorrect email or password.' });
        }

        const sessionId = crypto.randomUUID().replace(/-/g, '');
        await db.collection('sessions').insertOne({
            session_id: sessionId,
            user_email: email,
            created_at: new Date()
        });

        res.cookie('session_id', sessionId, {
            httpOnly: true,
            maxAge: 1000 * 86400 * 30, // 30 days
            path: '/'
        });
        return res.json({ status: 'success', message: 'Login successful' });

    } catch (e) {
        return res.status(500).json({ detail: `Login error: ${e.message}` });
    }
});

app.post('/api/auth/guest', async (req, res) => {
    const guestEmail = 'guest@medassist.local';
    try {
        let user = await db.collection('users').findOne({ email: guestEmail });
        if (!user) {
            const { hash, salt } = hashPassword('guest_pass_auto');
            await db.collection('users').insertOne({
                email: guestEmail,
                password_hash: hash,
                salt,
                name: 'Guest User',
                age: 30,
                phone: '+91 98765 00000'
            });
            await seedUserData(guestEmail, 'Guest User', 30, '+91 98765 00000');
        }

        const sessionId = crypto.randomUUID().replace(/-/g, '');
        await db.collection('sessions').insertOne({
            session_id: sessionId,
            user_email: guestEmail,
            created_at: new Date()
        });

        res.cookie('session_id', sessionId, {
            httpOnly: true,
            maxAge: 1000 * 86400 * 30, // 30 days
            path: '/'
        });
        return res.json({ status: 'success', message: 'Guest login successful' });
    } catch (e) {
        return res.status(500).json({ detail: `Guest login error: ${e.message}` });
    }
});

app.post('/api/auth/logout', async (req, res) => {
    const sessionId = req.cookies.session_id;
    try {
        if (sessionId) {
            await db.collection('sessions').deleteOne({ session_id: sessionId });
        }
    } catch (e) {
        console.error('Logout db error:', e.message);
    }
    res.cookie('session_id', '', {
        httpOnly: true,
        maxAge: 0,
        path: '/'
    });
    return res.json({ status: 'success', message: 'Logged out successfully' });
});

app.get('/api/auth/status', requireAuth, async (req, res) => {
    try {
        const user = await db.collection('users').findOne({ email: req.user_email });
        if (user) {
            return res.json({
                email: user.email,
                name: user.name,
                age: user.age,
                phone: user.phone
            });
        }
        return res.status(404).json({ detail: 'User not found' });
    } catch (e) {
        return res.status(500).json({ detail: e.message });
    }
});

// ================= CORE DATA ENDPOINTS =================

app.get('/api/all-data', requireAuth, async (req, res) => {
    const user_email = req.user_email;
    try {
        const medications = await db.collection('medications')
            .find({ user_email })
            .project({ _id: 0, user_email: 0 })
            .toArray();

        const history = await db.collection('history')
            .find({ user_email })
            .project({ _id: 0, user_email: 0 })
            .toArray();

        const caregivers = await db.collection('caregivers')
            .find({ user_email })
            .project({ _id: 0, user_email: 0 })
            .toArray();

        const settingsDoc = await db.collection('settings').findOne({ user_email });
        let settings = {};
        if (settingsDoc) {
            const { _id, user_email: ue, ...rest } = settingsDoc;
            settings = rest;
        }

        return res.json({
            medications,
            history,
            caregivers,
            settings
        });
    } catch (e) {
        return res.status(500).json({ detail: e.message });
    }
});

app.post('/api/medications/sync', requireAuth, async (req, res) => {
    const user_email = req.user_email;
    const meds = req.body;
    if (!Array.isArray(meds)) {
        return res.status(400).json({ detail: 'Expected array of medications.' });
    }

    try {
        await db.collection('medications').deleteMany({ user_email });
        if (meds.length > 0) {
            const docs = meds.map(med => ({
                id: med.id,
                name: med.name,
                dosage: med.dosage,
                form: med.form || 'Tablet',
                frequency: med.frequency || 1,
                times: med.times || [],
                start: med.start,
                end: med.end || '',
                food: med.food || 'no',
                color: med.color || '#2C5E43',
                notes: med.notes || '',
                supply: med.supply || 30,
                refill: med.refill || 7,
                active: med.active !== undefined ? med.active : true,
                user_email
            }));
            await db.collection('medications').insertMany(docs);
        }
        return res.json({ status: 'success', message: 'Medications synced' });
    } catch (e) {
        return res.status(500).json({ detail: e.message });
    }
});

app.post('/api/history/sync', requireAuth, async (req, res) => {
    const user_email = req.user_email;
    const history = req.body;
    if (!Array.isArray(history)) {
        return res.status(400).json({ detail: 'Expected array of history.' });
    }

    try {
        await db.collection('history').deleteMany({ user_email });
        if (history.length > 0) {
            const docs = history.map(entry => ({
                id: entry.id,
                medId: entry.medId,
                medName: entry.medName,
                dosage: entry.dosage,
                time: entry.time,
                date: entry.date,
                status: entry.status,
                loggedAt: entry.loggedAt,
                color: entry.color,
                user_email
            }));
            await db.collection('history').insertMany(docs);
        }
        return res.json({ status: 'success', message: 'History synced' });
    } catch (e) {
        return res.status(500).json({ detail: e.message });
    }
});

app.post('/api/caregivers/sync', requireAuth, async (req, res) => {
    const user_email = req.user_email;
    const caregivers = req.body;
    if (!Array.isArray(caregivers)) {
        return res.status(400).json({ detail: 'Expected array of caregivers.' });
    }

    try {
        await db.collection('caregivers').deleteMany({ user_email });
        if (caregivers.length > 0) {
            const docs = caregivers.map(cg => ({
                id: cg.id,
                name: cg.name,
                relation: cg.relation || '',
                email: cg.email || '',
                phone: cg.phone || '',
                notify: cg.notify !== undefined ? cg.notify : true,
                user_email
            }));
            await db.collection('caregivers').insertMany(docs);
        }
        return res.json({ status: 'success', message: 'Caregivers synced' });
    } catch (e) {
        return res.status(500).json({ detail: e.message });
    }
});

app.post('/api/settings', requireAuth, async (req, res) => {
    const user_email = req.user_email;
    const settings = req.body;

    try {
        const update = {
            user_email,
            name: settings.name || '',
            age: settings.age !== undefined ? settings.age : 45,
            email: settings.email || '',
            phone: settings.phone || '',
            pushNotif: settings.pushNotif !== undefined ? settings.pushNotif : true,
            emailAlerts: settings.emailAlerts !== undefined ? settings.emailAlerts : false,
            missedAlerts: settings.missedAlerts !== undefined ? settings.missedAlerts : true,
            refillReminders: settings.refillReminders !== undefined ? settings.refillReminders : true,
            darkMode: settings.darkMode !== undefined ? settings.darkMode : false,
            fontSize: settings.fontSize || 'normal'
        };
        await db.collection('settings').replaceOne(
            { user_email },
            update,
            { upsert: true }
        );
        return res.json({ status: 'success', message: 'Settings saved successfully' });
    } catch (e) {
        return res.status(500).json({ detail: e.message });
    }
});

app.post('/api/clear-all', requireAuth, async (req, res) => {
    const user_email = req.user_email;
    try {
        await db.collection('medications').deleteMany({ user_email });
        await db.collection('history').deleteMany({ user_email });
        await db.collection('caregivers').deleteMany({ user_email });
        await db.collection('settings').deleteMany({ user_email });

        await db.collection('settings').insertOne({
            user_email,
            name: '',
            age: 0,
            email: user_email,
            phone: '',
            pushNotif: true,
            emailAlerts: false,
            missedAlerts: true,
            refillReminders: true,
            darkMode: false,
            fontSize: 'normal'
        });
        return res.json({ status: 'success', message: 'User data cleared successfully' });
    } catch (e) {
        return res.status(500).json({ detail: e.message });
    }
});

// Serve static frontend files
app.use('/css', express.static(path.join(__dirname, 'css')));
app.use('/js', express.static(path.join(__dirname, 'js')));

app.get('/', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
    const sessionId = req.cookies.session_id;
    if (sessionId) {
        try {
            const session = await db.collection('sessions').findOne({ session_id: sessionId });
            if (session) {
                return res.sendFile(path.join(__dirname, 'index.html'));
            }
        } catch (e) {
            console.error('Session verify error:', e.message);
        }
    }
    return res.sendFile(path.join(__dirname, 'login.html'));
});

// Serve other sub-pages directly if accessed (e.g. pages/...)
app.use('/pages', express.static(path.join(__dirname, 'pages')));

// Start Express Server
const PORT = process.env.PORT || 8001;
async function startServer() {
    try {
        await connectDB();
        const server = app.listen(PORT, '0.0.0.0', () => {
            console.log(`\n============================================================`);
            console.log(`  MedAssist Node.js Server is running on port ${PORT}`);
            console.log(`  Open in browser: http://localhost:${PORT}`);
            console.log(`============================================================\n`);
        }).on('error', (err) => {
            if (err.code === 'EADDRINUSE') {
                console.log(`\n============================================================`);
                console.log(`  NOTICE: MedAssist server is already running on port ${PORT}.`);
                console.log(`  Please navigate to http://127.0.0.1:${PORT} in your browser.`);
                console.log(`============================================================\n`);
                process.exit(0);
            } else {
                console.error('Express listen error:', err.message);
                process.exit(1);
            }
        });
    } catch (err) {
        console.error('Failed to boot Node.js server:', err.message);
        process.exit(1);
    }
}

startServer();
