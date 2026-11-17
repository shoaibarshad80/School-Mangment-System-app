#!/bin/bash
# Wait for server to be ready, then seed data
echo "[seed] Waiting for server..."
for i in $(seq 1 30); do
  if curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/api/state/health 2>/dev/null | grep -q "200"; then
    echo "[seed] Server ready. Seeding data..."
    break
  fi
  sleep 1
done

# Seed school data (students, teachers, etc.) via single-key POSTs
cd /home/z/my-project
node -e "
const fs = require('fs');
const state = JSON.parse(fs.readFileSync('school-data.json', 'utf8'));
async function post(key, value) {
  await fetch('http://localhost:3000/api/state', {
    method: 'POST', headers: {'Content-Type':'application/json'},
    body: JSON.stringify({ key, value })
  });
}
(async () => {
  await post('students', state.students);
  await post('teachers', state.teachers);
  await post('staff', state.staff);
  await post('classes', state.classes);
  await post('subjects', state.subjects);
  await post('school', state.school);
  await post('feeStructure', state.feeStructure);
  await post('enabledModules', state.enabledModules);
  console.log('[seed] School data seeded');
})();
" 2>&1

# Seed fee collections for chart
node -e "
const classNames = ['Grade 6','Grade 7','Grade 8','Grade 9','Grade 10'];
const studentNames = ['Abdullah Khan','Ayesha Ahmed','Bilal Hussain'];
const modes = ['Cash','Cheque','Bank Transfer'];
const collections = [];
const now = new Date();
for (let m = 5; m >= 0; m--) {
  const d = new Date(now.getFullYear(), now.getMonth() - m, 1);
  const ms = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  const num = 8 + Math.floor(Math.random() * 8);
  for (let i = 0; i < num; i++) {
    const day = 1 + Math.floor(Math.random() * 28);
    const date = ms + '-' + String(day).padStart(2, '0');
    const amount = 2000 + Math.floor(Math.random() * 4000);
    collections.push({ id:'FC-'+date.replace(/-/g,'')+'-'+String(i).padStart(2,'0'), receiptNo:'RCPT-'+date.replace(/-/g,'')+'-'+String(100+i), studentId:'SCH-2026-'+String(1+Math.floor(Math.random()*20)).padStart(4,'0'), studentName:studentNames[Math.floor(Math.random()*studentNames.length)], class:classNames[Math.floor(Math.random()*classNames.length)], date, amount, mode:modes[Math.floor(Math.random()*modes.length)], tuition:amount, feeType:'Tuition' });
  }
}
const todayStr = new Date().toISOString().slice(0, 10);
for (let i = 0; i < 3; i++) { collections.push({ id:'FC-TODAY-'+i, receiptNo:'RCPT-TODAY-'+i, studentId:'SCH-2026-000'+(i+1), studentName:studentNames[i], class:classNames[i%5], date:todayStr, amount:2000+i*500, mode:'Cash', tuition:2000+i*500, feeType:'Tuition' }); }
fetch('http://localhost:3000/api/state', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({ key:'feeCollections', value:collections }) }).then(r=>r.json()).then(d=>console.log('[seed] Fee collections:', collections.length));
" 2>&1

# Seed SaaS tables
node -e "
const Database = require('better-sqlite3');
const db = new Database('.next/standalone/school-data.db');
db.prepare('INSERT OR IGNORE INTO saas_admins (id, email, password_hash, name) VALUES (?, ?, ?, ?)').run('saas-admin-001', 'admin@edudesk.com', 'dummy-hash', 'SaaS Owner');
const tenants = [
  ['t-001', 'Greenwood High', 'greenwood', 'active', 50],
  ['t-002', 'City Public School', 'city-public', 'active', 50],
  ['t-003', 'St. Mary Academy', 'st-mary', 'suspended', 50],
  ['t-004', 'Beaconhouse School', 'beaconhouse', 'active', 50],
  ['t-005', 'Delhi Public School', 'delhi-public', 'active', 50],
];
const insertT = db.prepare('INSERT OR IGNORE INTO tenants (id, name, slug, status, max_users) VALUES (?, ?, ?, ?, ?)');
tenants.forEach(t => insertT.run(...t));
const now = new Date();
const subs = [
  ['s-001', 't-001', 'pro', 'active', null, '2026-10-01', '2026-12-01'],
  ['s-002', 't-002', 'trial', 'trial', new Date(now.getTime() + 12*86400000).toISOString(), null, null],
  ['s-003', 't-003', 'enterprise', 'active', null, '2026-09-15', '2026-12-15'],
  ['s-004', 't-004', 'trial', 'trial_expired', new Date(now.getTime() - 3*86400000).toISOString(), null, null],
  ['s-005', 't-005', 'trial', 'trial', new Date(now.getTime() + 5*86400000).toISOString(), null, null],
];
const insertS = db.prepare('INSERT OR IGNORE INTO subscriptions (id, tenant_id, plan_tier, status, trial_ends_at, current_period_start, current_period_end) VALUES (?, ?, ?, ?, ?, ?, ?)');
subs.forEach(s => insertS.run(...s));
console.log('[seed] SaaS tables seeded');
db.close();
" 2>&1

echo "[seed] Done!"
