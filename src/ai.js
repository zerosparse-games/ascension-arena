// CPU opponent. Produces the same input snapshots as the player's controls.

const DIFFICULTY = {
  easy:   { react: 0.45, vanish: 0.08, block: 0.15, dodge: 0.1,  aggro: 0.45, comboKeep: 0.35, blastGap: 0.7,  maxLevel: 1, superChance: 0.15 },
  normal: { react: 0.28, vanish: 0.3,  block: 0.35, dodge: 0.35, aggro: 0.6,  comboKeep: 0.7,  blastGap: 0.45, maxLevel: 2, superChance: 0.3 },
  hard:   { react: 0.14, vanish: 0.55, block: 0.6,  dodge: 0.6,  aggro: 0.75, comboKeep: 0.95, blastGap: 0.3,  maxLevel: 3, superChance: 0.45 },
};

export class AI {
  constructor(me, difficulty = 'normal') {
    this.me = me;
    this.p = DIFFICULTY[difficulty] || DIFFICULTY.normal;
    this.plan = 'approach';
    this.planT = 0;
    this.strafe = 1;
    this.blastT = 0;
    this.guardT = 0;
    this.seenHit = 0;
    this.vanishDelay = null;
    this.dodgeCd = 0;
  }

  snapshot(dt) {
    const me = this.me, op = me.opponent, P = this.p;
    const out = { mx: 0, my: 0, held: {}, pressed: {} };
    if (me.state === 'ko') return out;
    this.planT -= dt;
    this.blastT -= dt;
    this.dodgeCd -= dt;
    const d = me.dist ?? 10;

    // Vanish out of combos
    if ((me.state === 'hitstun' || me.state === 'knock') && me.hitCounter !== this.seenHit) {
      this.seenHit = me.hitCounter;
      if (me.ki >= 25 && this.vanishDelay === null && Math.random() < P.vanish) this.vanishDelay = P.react;
    }
    if (this.vanishDelay !== null) {
      this.vanishDelay -= dt;
      if (this.vanishDelay <= 0) { out.pressed.dash = true; this.vanishDelay = null; }
      return out;
    }

    // Block incoming melee
    const threat = (op.state === 'combo' || op.state === 'rush') && d < 5;
    if (threat && me.state === 'free' && this.guardT <= 0 && Math.random() < P.block * dt * 10) this.guardT = 0.5 + Math.random() * 0.4;
    if (this.guardT > 0) {
      this.guardT -= dt;
      out.held.guard = true;
      return out;
    }

    // Side-step beams
    if ((op.state === 'beamCharge' || op.state === 'beam') && me.state === 'free' && this.dodgeCd <= 0) {
      this.dodgeCd = 0.5;
      if (Math.random() < P.dodge) { out.mx = this.strafe; out.held.up = Math.random() < 0.5; out.pressed.dash = true; return out; }
    }

    if (this.planT <= 0) this.choosePlan(d);

    switch (this.plan) {
      case 'approach':
        out.my = 1; out.mx = this.strafe * 0.3;
        if (d < 14 && Math.random() < dt * 3) out.pressed.attack = true;
        break;
      case 'combo':
        out.my = d > 2 ? 1 : 0;
        out.mx = this.strafe * 0.4;
        if (me.state === 'free' && Math.random() < dt * 6) out.pressed.attack = true;
        break;
      case 'zone':
        out.my = d < 16 ? -0.8 : d > 30 ? 0.6 : 0;
        out.mx = this.strafe;
        if (this.blastT <= 0 && me.ki > 10) { out.pressed.blast = true; this.blastT = P.blastGap * (0.6 + Math.random()); }
        break;
      case 'circle':
        out.mx = this.strafe; out.my = d > 6 ? 0.4 : -0.2;
        if (this.blastT <= 0 && me.ki > 15) { out.pressed.blast = true; this.blastT = P.blastGap * 2; }
        break;
      case 'charge':
        if (d < 9 || me.ki >= 95) this.planT = 0;
        else out.held.charge = true;
        break;
      case 'transform':
        out.pressed.transform = true;
        this.planT = 0;
        break;
      case 'super':
        out.pressed.super = true;
        this.planT = 0;
        break;
    }

    // Keep the combo going
    if (me.state === 'combo' && Math.random() < P.comboKeep * dt * 12) out.pressed.attack = true;

    // Follow the opponent's altitude (everyone can fly)
    const dy = op.pos.y - me.pos.y;
    if (!out.held.charge) {
      if (dy > 1.2) out.held.up = true;
      else if (dy < -1.2 && me.flying) out.held.down = true;
    }
    return out;
  }

  choosePlan(d) {
    const me = this.me, P = this.p, r = Math.random();
    this.strafe = Math.random() < 0.5 ? -1 : 1;
    if (me.ki >= 50 && me.level < P.maxLevel && d > 6 && r < 0.55) { this.plan = 'transform'; this.planT = 0.3; }
    else if (me.ki >= 40 && d > 6 && d < 70 && r < P.superChance) { this.plan = 'super'; this.planT = 0.3; }
    else if (me.ki < 25 && d > 14 && r < 0.6) { this.plan = 'charge'; this.planT = 1 + Math.random(); }
    else if (d > 10) { this.plan = Math.random() < P.aggro ? 'approach' : 'zone'; this.planT = 1.2 + Math.random(); }
    else { this.plan = Math.random() < P.aggro ? 'combo' : 'circle'; this.planT = 0.8 + Math.random() * 0.8; }
  }
}
