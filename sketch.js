let bossImg;
let dungeonBG;
let bossHitSound;
let playerJumpSound;

let mobileInput = {
  left: false,
  right: false,
  jump: false,
};

const preGameSettings = {
  MAX_HP: 100,
  MAX_VELOCITY: 75,
  START_POS: { x: 200, y: 330 },
  BOSS_START_POS: { x: 650, y: 300 },
  GRAVITY: 2,
  CHARACTER_SIZE: 40,
  DMG_ROTATION_SIZE: 1.5,
  DMG_ROTATION_MAX: 20,
  BOSS_FLASH_FRAMES: 20,
  DMG_MULTI: 1,
};
let pgs = preGameSettings;

let gameState = "preStart";

let playerData = {
  hp: 100,
  maxHp: 100,
  pos: null,
  vel: { x: 0, y: 0 },
  airborne: false,
};
let pd = playerData;

let bossData = {
  hp: 2000,
  //phase: 1,
  maxHp: 2000,
  speed: 10,
  pos: null,
  r: 0,
  targetPosX: null,
  w: 120,
  h: 120,
  attack: null,
  sinceAttack: 0,
  attackTime: 180,
  hitPlayer: false,
  midCharge: false,
  chargeSide: -1,
};
let bd = bossData;

let platforms = {
  ground: { x: 400, y: 400, w: 950, h: 100 },
};

let r = pgs.CHARACTER_SIZE / 2;

let startTime = 0;
let debounceBoss = 0;
let debounceDamage = 0;
let debounceDust = 0;
let debounceJump = 0;
let debounceTakeDamage = 0;

let debounceBossFlash = 0;

let takeDamageDuration = 180; //frames
//--------
let bossBarColor = null;

let particles = [];
let damageIndicators = [];
//------
let noDamageTaken = true;
let timeForStar = 120000;
//
let possibleBossAttacks = ["Charge Attack"];
let bossAttackProperties = {
  Charge: { grace: 90 },
  //Slam: { grace: 90 },
};
let bap = bossAttackProperties;
let graceBoss = 0;

function setupMobileControls() {
  const container = document.getElementById("mobile-controls");
  if (!container) return;
  const btnLeft = document.getElementById("btn-left");
  const btnRight = document.getElementById("btn-right");
  const btnJump = document.getElementById("btn-jump");
  let audioUnlocked = false;

  function unlockAudioOnce() {
    if (audioUnlocked) return;
    [bossHitSound, playerJumpSound].forEach((snd) => {
      if (snd && snd.elt) {
        snd.elt.muted = true;
        snd.elt
          .play()
          .then(() => {
            snd.elt.pause();
            snd.elt.currentTime = 0;
            snd.elt.muted = false;
          })
          .catch(() => {
            snd.elt.muted = false;
          });
      }
    });
    audioUnlocked = true;
  }

  function syncTouches(e) {
    e.preventDefault();
    unlockAudioOnce();
    let left = false;
    let right = false;
    let jump = false;
    for (let i = 0; i < e.touches.length; i++) {
      const t = e.touches[i];
      const el = document.elementFromPoint(t.clientX, t.clientY);
      const btn = el ? el.closest("button") : null;
      if (!btn) continue;
      if (btn.id === "btn-left") left = true;
      if (btn.id === "btn-right") right = true;
      if (btn.id === "btn-jump") jump = true;
    }
    if (jump && gameState === "end") {
      window.location.reload();
      return;
    }
    mobileInput.left = left;
    mobileInput.right = right;
    mobileInput.jump = jump;
    btnLeft.classList.toggle("active", left);
    btnRight.classList.toggle("active", right);
    btnJump.classList.toggle("active", jump);
  }

  container.addEventListener("touchstart", syncTouches, { passive: false });
  container.addEventListener("touchmove", syncTouches, { passive: false });
  container.addEventListener("touchend", syncTouches, { passive: false });
  container.addEventListener("touchcancel", syncTouches, { passive: false });

  [
    [btnLeft, "left"],
    [btnRight, "right"],
    [btnJump, "jump"],
  ].forEach(([btn, key]) => {
    const setMouse = (state) => () => {
      mobileInput[key] = state;
      btn.classList.toggle("active", state);
      if (state && gameState === "end") window.location.reload();
    };
    btn.addEventListener("mousedown", setMouse(true));
    btn.addEventListener("mouseup", setMouse(false));
    btn.addEventListener("mouseleave", setMouse(false));
  });
}

function renderBossAttacks() {
  let bossHpRatio = bd.hp / bd.maxHp;

  if (bd.attack == "Charge Attack") {
    if (5 + bap.Charge.grace * bossHpRatio > graceBoss) {
      bd.chargeSide = pd.pos.x < bd.pos.x ? -1 : 1;
      bd.targetPosX = pd.pos.x;
      graceBoss++;
      particles.push({
        type: "Dust",
        pos: {
          x: bd.pos.x - (bd.w / 2) * bd.chargeSide,
          y: bd.pos.y + bd.h / 2,
        },
        spreadSpeed: { s1: 0.75, s2: 1.5 },
        spreadSize: { s1: 15, s2: 35 },
        rotTime: 0,
        endRotTime: 75,
        rotation: bd.chargeSide == -1 ? -25 : 205,
        spreadAngle: { x: 50, y: 50 },
      });
      return;
    }
    if (!bd.midCharge) {
      bd.midCharge = true;
      bd.hitPlayer = false;
    }
    bd.pos.x += bd.chargeSide * bd.speed;
    if (
      abs(bd.pos.x - bd.targetPosX) <= bd.speed ||
      bd.pos.x >= width - bd.w / 2 ||
      bd.pos.x <= bd.w / 2
    ) {
      bd.pos.x = constrain(bd.pos.x, bd.w / 2, width - bd.w / 2);
      bd.midCharge = false;
      bd.attack = null;
      bd.sinceAttack = 0;
      graceBoss = 0;
    }
  }
}
function bossAttackChooser() {
  let bossHpRatio = bd.hp / bd.maxHp;
  if (bd.attack !== null) {
    return;
  }
  if (bd.sinceAttack <= bd.attackTime / 3 + bd.attackTime * bossHpRatio) {
    bd.sinceAttack++;
    return;
  }
  bd.sinceAttack = 0;
  if (bossHpRatio < 0.5) {
    bd.speed = 10 + (1 - bossHpRatio) * 5;
  } else {
    bd.speed = 10;
  }
  let randomAttack = random(possibleBossAttacks);
  if (bd.attack == null) {
    bd.attack = randomAttack;
  }
}

function calculateDamage(hitSpeedDamage) {
  //successful hit
  let damageDealt = hitSpeedDamage * pgs.DMG_MULTI;
  bd.hp -= damageDealt;
  bd.hp = constrain(bd.hp, 0, bd.maxHp);

  //audio hit
  if (bd.hp > 0) {
    bossHitSound.volume(0.3);
    bossHitSound.time(0);
    bossHitSound.play();
  }

  if (damageDealt >= pgs.MAX_VELOCITY) {
    bossHitSound.speed(random(1.4, 1.6));
    if (pd.hp + 5 < pd.maxHp) {
      pd.hp += 5;
    } else {
      pd.hp = pd.maxHp;
    }
  } else {
    bossHitSound.speed(random(0.9, 1.1));
  }

  debounceBossFlash = pgs.BOSS_FLASH_FRAMES;
  bossBarColor = color(255, 255, 255);
  damageIndicators.push({
    damage: damageDealt,
    x: pd.pos.x + random(-20, 20),
    y: pd.pos.y,
    r: 0,
    rSide: 1,
    alpha: 255 + damageDealt * 3,
  });
  let maxVelR = abs(pd.vel.x) / pgs.MAX_VELOCITY;
  let density = 10 * maxVelR;
  for (let i = 0; i < density; i++) {
    particles.push({
      type: "Shadow",
      pos: { x: pd.pos.x, y: pd.pos.y + r },
      spreadSpeed: { s1: 0.25 + 0.5 * maxVelR, s2: 0.25 + 1.0 * maxVelR },
      rotTime: 0,
      endRotTime: 75,
      spreadAngle: { x: 75, y: 180 },
    });
  }
}
//------
let preStartElements = {
  playButton: {
    w: 175,
    h: 65,

    orgW: 175,
    orgH: 65,
  },
};
let pse = preStartElements;

//------
function preStartScreen() {
  push();
  tint(80, 122);
  image(dungeonBG, width / 2, height / 2 + 40, width, height + 80);
  strokeWeight(6);
  stroke(115, 138, 209);
  fill(143, 170, 255);
  rect(width / 2, 70, width + 40, 70);
  textSize(46);
  fill(255);
  textStyle(BOLD);

  text("Boss Collision", width / 2, 70);
  textSize(24);
  noStroke();
  text(
    "Hold A / D or Arrows: Move\n Hold W / Space: Jump\n Jump while moving to gain speed & smash the Boss!",
    width / 2,
    height / 2
  );
  let playButtonX = width / 2;
  let playButtonY = 300;
  let playButtonW = pse.playButton.w;
  let playButtonH = pse.playButton.h;

  if (
    abs(mouseX - playButtonX) <= playButtonW / 2 &&
    abs(mouseY - playButtonY) <= playButtonH / 2
  ) {
    pse.playButton.w = lerp(pse.playButton.w, pse.playButton.orgW * 1.1, 0.2);
    pse.playButton.h = lerp(pse.playButton.h, pse.playButton.orgH * 1.1, 0.2);
    textSize(42);
    if (mouseIsPressed) {
      gameState = "playing";
      startTime = millis();
    }
  } else {
    textSize(38);
    pse.playButton.w = lerp(pse.playButton.w, pse.playButton.orgW, 0.2);
    pse.playButton.h = lerp(pse.playButton.h, pse.playButton.orgH, 0.2);
  }
  if (keyIsDown("Enter")) {
    gameState = "playing";
    startTime = millis();
  }
  stroke(115, 138, 209);
  fill(143, 170, 255);
  strokeWeight(4);
  rect(playButtonX, playButtonY, playButtonW, playButtonH, 40);
  fill(255, 255, 255);
  text("Play", playButtonX, playButtonY);
  pop();
}

//-----
function updateIndicators() {
  for (let v in damageIndicators) {
    let indicator = damageIndicators[v];
    indicator.alpha = indicator.alpha - 2;
  }
  damageIndicators = damageIndicators.filter(
    (indicator) => indicator.alpha > 0
  );
}

function updateParticles() {
  push();
  for (let v in particles) {
    let p = particles[v];
    let rotProgression = 1 - p.rotTime / p.endRotTime;
    p.rotTime = p.rotTime + 1;
    let rotation = p.rotation ? p.rotation : -90;
    let angleDeg = rotation + random(-p.spreadAngle.y, p.spreadAngle.y);
    if (!p.vel) {
      let spreadSpeed = random(p.spreadSpeed.s1, p.spreadSpeed.s2);
      p.vel = {
        x: cos(angleDeg) * spreadSpeed,
        y: sin(angleDeg) * spreadSpeed,
      };
    }
    p.pos.x += p.vel.x * rotProgression;
    p.pos.y += p.vel.y * rotProgression;
  }
  particles = particles.filter((p) => p.rotTime < p.endRotTime);
  pop();
}
//------------
//------------
function collisionChecker(coll) {
  if (coll == "platform") {
    for (let v in platforms) {
      let p = platforms[v];

      let offsetY = 10;
      let platformHitX = abs(pd.pos.x - p.x) < p.w / 2 + r;
      let platformHitY = abs(pd.pos.y - p.y) + offsetY < p.h / 2 + r;

      if (platformHitX && platformHitY && pd.vel.y >= 0) {
        return true;
      }
    }
  }
  if (coll == "boss") {
    let prevY = pd.pos.y - pd.vel.y / 3;

    let overlapX = bd.w / 2 + r - abs(pd.pos.x - bd.pos.x);
    let overlapY = bd.h / 2 + r - abs(pd.pos.y - bd.pos.y);

    let aboveTop = bd.pos.y - bd.h / 2 > prevY;
    let belowBottom = bd.pos.y + bd.h / 2 < prevY;

    if (overlapX > 0 && overlapY > 0) {
      return [overlapX, aboveTop, belowBottom];
    }
  }
}

function physicsCalculator() {
  let applyGravity = true;

  let bossColl = collisionChecker("boss");

  if (bossColl) {
    //boss hit
    let topHit = bossColl[1];
    let bottomHit = bossColl[2];

    let pushDirY = pd.pos.y < bd.pos.y ? -1 : 1;
    let pushDirX = pd.pos.x < bd.pos.x ? -1 : 1;

    let hitSpeedDamage = abs(round(pd.vel.x));

    if (topHit || bottomHit) {
      if (topHit) {
        applyGravity = false;
      }
      if (abs(pd.vel.y) >= 0) {
        pd.vel.y = (abs(pd.vel.y) / 2) * pushDirY;
      }
      pushDirX = constrain(pd.vel.x, -1, 1);
    }
    if (
      (debounceBoss <= 0 && !(topHit || bottomHit)) ||
      abs(pd.vel.x) >= pgs.MAX_VELOCITY / 2
    ) {
      pd.vel.x = (bd.speed * bd.midCharge + abs(pd.vel.x / 2)) * pushDirX;
    }
    // player take charge damage
    let chargeDirection = bd.chargeSide;
    if (
      bd.hitPlayer == false &&
      bd.midCharge == true &&
      pushDirX == chargeDirection &&
      debounceDamage <= 0
    ) {
      debounceDamage = 50;
      debounceBoss = 40;
      //console.log("take damage");
      pd.hp -= 10;
      noDamageTaken = false;
      debounceTakeDamage = takeDamageDuration;
      pd.hp = constrain(pd.hp, 0, 100);
      bd.hitPlayer = true;
      pd.vel.x = abs(pd.vel.x / 2) * pushDirX * 10;
    }
    // try a strike
    if (hitSpeedDamage > pgs.MAX_VELOCITY / 3 && debounceDamage <= 0) {
      debounceDamage = 20;
      debounceBoss = 40;
      calculateDamage(hitSpeedDamage);
    }
  }

  if (collisionChecker("platform")) {
    if (pd.vel.y > 3) {
      if (debounceDust <= 0) {
        debounceDust = 30;
        let maxVelR = abs(pd.vel.x) / pgs.MAX_VELOCITY;
        let density = 30 * maxVelR;
        for (let i = 0; i < density; i++) {
          particles.push({
            type: "Dust",
            pos: { x: pd.pos.x, y: pd.pos.y + r },
            spreadSpeed: { s1: 0.25 + 1.0 * maxVelR, s2: 0.25 + 2.0 * maxVelR },
            rotTime: 0,
            endRotTime: 60,
            spreadAngle: { x: 75, y: 75 },
          });
        }
      }
      pd.vel.y *= -0.35;
    } else {
      pd.vel.y = 0;
    }
    pd.airborne = false;
  } else {
    if (applyGravity) {
      pd.vel.y += 2;
    }
  }

  pd.pos.y += pd.vel.y / 3;
  pd.pos.x += pd.vel.x / 3;

  pd.vel.x = constrain(pd.vel.x, -pgs.MAX_VELOCITY, pgs.MAX_VELOCITY);
  pd.pos.x = constrain(
    pd.pos.x,
    0 + pgs.CHARACTER_SIZE / 4,
    width - pgs.CHARACTER_SIZE / 4
  );
  //movement
  let maxVelR = abs(pd.vel.x) / pgs.MAX_VELOCITY;
  if (
    (keyIsDown("KeyA") || keyIsDown("ArrowLeft") || mobileInput.left) &&
    debounceBoss <= 0
  ) {
    if (pd.vel.x >= -25) {
      pd.vel.x += -0.85;
    }
    if (pd.airborne && pd.vel.x > 0) {
      pd.vel.x *= -1;
    }
  } else if (
    (keyIsDown("KeyD") || keyIsDown("ArrowRight") || mobileInput.right) &&
    debounceBoss <= 0
  ) {
    if (pd.vel.x <= 25) {
      pd.vel.x += 0.85;
    }
    if (pd.airborne && pd.vel.x < 0) {
      pd.vel.x *= -1;
    }
  } else {
    if (abs(pd.vel.x) > 0) {
      pd.vel.x = lerp(pd.vel.x, 0, 0.05);
    }
  }
  if (
    (keyIsDown("KeyW") ||
      keyIsDown("Space") ||
      keyIsDown("ArrowUp") ||
      mobileInput.jump) &&
    debounceJump <= 0
  ) {
    if (pd.airborne == false) {
      pd.vel.y = -50;
      debounceJump = 20;
      playerJumpSound.volume(0.15 + 0.25 * constrain(maxVelR, 0, 1));
      playerJumpSound.time(0);
      playerJumpSound.elt.play().catch((err) => {
        console.error("ZIPLAMA: " + err.name + " — " + err.message);
      });
      pd.airborne = true;
      if (abs(pd.vel.x) > 0) {
        pd.vel.x *= 1.5;
      }
    }
  }
}

//------------
let rememberGameState = null;
function keyPressed(keys) {
  if (gameState === "end" && keys.code == "KeyR") {
    window.location.reload();
  }
}
//------------
function renderParticles() {
  push();
  for (let v in particles) {
    let p = particles[v];
    if (p.type == "Dust") {
      stroke(170, 170, 170, 120 * (1 - p.rotTime / p.endRotTime));
      fill(170, 170, 170, 120 * (1 - p.rotTime / p.endRotTime));
      circle(p.pos.x, p.pos.y, 15);
    }
    if (p.type == "Shadow") {
      stroke(0, 0, 0, 60 * (1 - p.rotTime / p.endRotTime));
      fill(0, 0, 0, 60 * (1 - p.rotTime / p.endRotTime));
      square(p.pos.x, p.pos.y, 15);
    }
  }
  pop();
}

function renderPlatform() {
  push();
  image(dungeonBG, width / 2, height / 2 + 40, width, height + 80);
  fill(0);
  let g = platforms.ground;
  noStroke();
  fill(122, 122, 255, 60);
  rect(g.x, g.y, g.w, g.h);

  strokeWeight(4);
  pop();
}

function renderIndicators() {
  for (let v in damageIndicators) {
    let indicator = damageIndicators[v];
    push();
    let indicateDamageRatio = min(indicator.damage / pgs.MAX_VELOCITY, 2);
    if (indicator.rSide == 1) {
      indicator.r += pgs.DMG_ROTATION_SIZE + indicateDamageRatio * 3;
      if (indicator.r > pgs.DMG_ROTATION_MAX + indicateDamageRatio * 15) {
        indicator.rSide = -1;
      }
    } else if (indicator.rSide == -1) {
      indicator.r -= pgs.DMG_ROTATION_SIZE + indicateDamageRatio * 3;
      if (indicator.r < -pgs.DMG_ROTATION_MAX - indicateDamageRatio * 15) {
        indicator.rSide = 1;
      }
    }
    translate(indicator.x, indicator.y);
    textSize(56 * indicateDamageRatio);
    rotate(indicator.r);
    if (indicator.damage >= pgs.MAX_VELOCITY) {
      strokeWeight(3);
      stroke(160, 160, 50, indicator.alpha);
      fill(255, 255, 50, indicator.alpha);
      textStyle(BOLD);
      text(indicator.damage + "!!", 0, 0);
    } else {
      textStyle(NORMAL);
      strokeWeight(1);
      stroke(160, 50, 50, indicator.alpha);
      fill(255, 50, 50, indicator.alpha);
      text(indicator.damage, 0, 0);
    }

    pop();
  }
}

function renderCharacter() {
  push();
  fill(255);
  strokeWeight(3);
  let lerpRatio = -0.5 + (abs(pd.vel.x) / pgs.MAX_VELOCITY) * 2;
  let velColor = lerpColor(
    color(255, 255, 255),
    color(255, 0, 0),
    constrain(lerpRatio, 0, 1)
  );
  let velColor2 = lerpColor(
    color(213, 213, 213),
    color(255, 0, 0),
    constrain(lerpRatio, 0, 1)
  );
  stroke(velColor2);
  circle(pd.pos.x, pd.pos.y, pgs.CHARACTER_SIZE);
  noStroke();
  fill(velColor);
  circle(pd.pos.x, pd.pos.y, pgs.CHARACTER_SIZE / 1.5);
  pop();

  push();
  if (debounceTakeDamage > 0) {
    let timePassedR = constrain(debounceTakeDamage / takeDamageDuration, 0, 1);
    fill(255, 0, 0, 100 * timePassedR);
    rect(0, 0, width * 2, height * 2);
  }
  pop();
}

function renderBoss() {
  push();
  beginClip();
  rect(bd.pos.x, bd.pos.y, bd.w, bd.h, 15);
  endClip();
  fill(0);
  //rect(bd.pos.x, bd.pos.y, bd.w, bd.h, 15);
  if (debounceBossFlash > 0) {
    tint(255, 255 * (1 - debounceBossFlash / 20));
    fill(255, 255, 255);
    rect(bd.pos.x, bd.pos.y, bd.w + 4, bd.h + 4, 15);
  }
  image(bossImg, bd.pos.x, bd.pos.y, bd.w, bd.h);
  pop();
}

function renderBossBar() {
  let barW = 400;
  let barH = 30;
  let hpRatio = constrain(bd.hp / bd.maxHp, 0, 1);
  let flashRatio = constrain(debounceBossFlash / pgs.BOSS_FLASH_FRAMES, 0, 1);

  push();
  fill(0, 0, 0);
  rect(width / 2, 30, 405, 30, 20);
  beginClip();
  rect(width / 2, 30, 400, 30, 20);
  endClip();
  fill(120, 0, 0);
  rect(width / 2, 30, 400, 30, 20);
  //
  fill(bossBarColor);
  bossBarColor = lerpColor(bossBarColor, color(255, 0, 0), 0.05);
  rectMode(CORNER);
  rect(width / 2 - barW / 2, 30 - barH / 2, barW * hpRatio, barH, 20);
  pop();

  push();
  fill(255, 255, 255);
  textSize(24);
  textStyle(BOLD);
  textFont("Arial");
  text("Boss: " + bd.hp + " HP", width / 2, 30);
  pop();
}
function renderPlayerBar() {
  let barX = 100;
  let barY = 30;
  let barW = 125;
  let barH = 25;
  let hpRatio = constrain(pd.hp / pd.maxHp, 0, 1);

  push();
  noStroke();
  fill(0, 120, 0);
  rect(barX, barY, barW + 5, barH + 2, 20);
  beginClip();
  rect(barX, barY, barW, barH, 20);
  endClip();
  fill(0, 120, 0);
  rect(barX, barY, barW, barH, 20);
  //
  fill(0, 255, 0);
  rectMode(CORNER);
  rect(barX - barW / 2, barY - barH / 2, barW * hpRatio, barH, 20);
  pop();

  push();
  fill(255, 255, 255);
  textSize(18);
  textStyle(BOLD);
  textFont("Arial");
  text(pd.hp + "/" + pd.maxHp, barX, 30);
  pop();
}
//------------
//------------
async function setup() {
  frameRate(60);
  createCanvas(800, 400);
  pd.pos = createVector(pgs.START_POS.x, pgs.START_POS.y);
  bd.pos = createVector(pgs.BOSS_START_POS.x, pgs.BOSS_START_POS.y);
  bossBarColor = color(255, 0, 0);
  bossImg = await loadImage("Boss.png");
  dungeonBG = await loadImage("dungeonBG.png");
  bossHitSound = createAudio("hitBoss.wav");
  playerJumpSound = createAudio("jumpBall.wav");
  bossHitSound.elt.preservesPitch = false;
  setupMobileControls()
  pixelDensity(min(displayDensity(),1.5))
  rectMode(CENTER);
  imageMode(CENTER);
  textAlign(CENTER, CENTER);
  angleMode(DEGREES);
  noSmooth();
}

function checkGameState() {
  if (pd.hp <= 0) {
    gameState = "lost";
  } else if (bd.hp <= 0) {
    gameState = "won";
  }
}
let endingOnce = false;
let endBounceBoss = false;
let timeStampt = 0;

function endingCutscene() {
  if (gameState == "lost") {
    background(0);
    fill(255);
    textSize(48);
    textStyle(BOLD);
    text("You lost!", width / 2, height / 2);
    textSize(26);
    text("Press 'R' to try again.", width / 2, height / 2 + 50);
    gameState = "end";
  }
  if (gameState == "won") {
    background(0);
    if (endingOnce == false) {
      endingOnce = true;
      timeStampt = millis();
      pd.pos = createVector(0, height / 2 + 80);
      pd.vel = createVector(0, 0);
      bd.pos = createVector(width / 2, height / 2);
    }
    if (
      pd.pos.x >= bd.pos.x - bd.w / 2 &&
      endBounceBoss == false &&
      endingOnce == true
    ) {
      endBounceBoss = true;
    }

    push();
    fill(255);
    noStroke();
    circle(pd.pos.x, pd.pos.y, pgs.CHARACTER_SIZE);
    if (endBounceBoss) {
      pd.pos.x -= 2.5;
    } else {
      pd.pos.x += 10;
    }
    pd.pos.y -= 3;

    translate(width / 2, height / 2);
    fill(255);
    if (endBounceBoss == true && millis() - timeStampt < 2200) {
      bd.r += 0.25;
    }
    rotate(bd.r);
    noStroke();
    rect(0, 0, bd.w, bd.h, 15);
    pop();
    if (endBounceBoss == true && millis() - timeStampt >= 2200) {
      fill(255);
      textSize(48);
      textStyle(BOLD);
      text("YOU WON!", width / 2, 70);
      let ms = timeStampt - startTime;
      let secs = floor(ms / 1000) % 60;
      let mins = floor(ms / 1000 / 60);
      textSize(26);
      text("Press 'R' to try again.", width / 1.25, 210);
      fill(255, 255, 0);
      textSize(38);

      if (timeStampt - startTime < timeForStar && noDamageTaken == true) {
        textSize(48);
        fill(255, 215, 0);
        text("★★★", width / 1.25, 170);
        textSize(36);
        text("Perfect!", width / 1.25, 130);
      } else if (
        timeStampt - startTime < timeForStar ||
        noDamageTaken == true
      ) {
        textSize(24);
        if (!noDamageTaken) {
          text("Try not taking any damage.", width / 1.25, 130);
        } else {
          text("Try finishing under 2 mins.", width / 1.25, 130);
        }
        textSize(38);
        text("★★☆", width / 1.25, 170);
      } else {
        textSize(24);
        text("Try under 2 mins \n without taking damage", width / 1.25, 120);
        textSize(38);
        text("★☆☆", width / 1.25, 170);
      }

      fill(255);
      textSize(38);
      text("Time Spent:\n" + mins + "m " + secs + "s", width / 2, 330);
      gameState = "end";
    }
  }
}
function draw() {
  if (gameState == "preStart") {
    preStartScreen();
  }
  if (gameState == "playing") {
    debounceBoss--;
    debounceDamage--;
    debounceDust--;
    debounceBossFlash--;
    debounceJump--;
    debounceTakeDamage--;
    physicsCalculator();

    renderPlatform();
    updateParticles();
    renderBoss();

    renderBossBar();
    renderPlayerBar();

    renderParticles();
    bossAttackChooser();
    renderBossAttacks();

    updateIndicators();
    renderIndicators();
    renderCharacter();

    checkGameState();
  }
  if (gameState === "won" || gameState === "lost") {
    endingCutscene();
  }
}
