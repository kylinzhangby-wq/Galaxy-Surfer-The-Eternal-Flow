/**
 * 🌠 宇宙巡航：永恒星光版
 * UX 改进：星星吃完后立即在随机位置重生，确保视觉丰满度。
 */

const UI = {
  active: "#00FFFF",
  star: "#FFDD00",
  bg: [5, 10, 25],
  deadzone: "rgba(255, 255, 255, 0.05)"
};

let video, handpose, hands = [];
let isModelReady = false;
let snake, scl = 30, cols, rows;
let foodArray = []; 
let score = 0, gameStarted = false;
let dustParticles = [], backgroundStars = [];
const STAR_COUNT = 6; // 屏幕上始终保持 6 颗星

function setup() {
  createCanvas(windowWidth, windowHeight);
  
  video = createCapture(VIDEO);
  video.size(640, 480);
  video.hide();

  if (typeof ml5 !== "undefined") {
    // 启用镜像翻转，符合直觉
    handpose = ml5.handPose(video, { flipped: true }, () => {
      isModelReady = true;
      handpose.detectStart(video, (res) => hands = res);
    });
  }

  initUniverse();
  snake = new Snake();
  
  // 初始化星群
  for (let i = 0; i < STAR_COUNT; i++) {
    foodArray.push(new Food());
  }
  
  frameRate(24);
}

function draw() {
  background(UI.bg[0], UI.bg[1], UI.bg[2], 90); 

  // 1. 远景星空
  for (let s of backgroundStars) { s.update(); s.show(); }
  
  // 2. 交互 HUD
  drawHUD();

  // 3. 游戏逻辑
  if (gameStarted) {
    // 慢速移动逻辑：每 5 帧移动一次
    if (frameCount % 5 === 0) snake.update();
  }
  
  // 处理碰撞与重生
  handleFoodCollision();

  // 4. 渲染物体 (增加发光滤镜)
  push();
  drawingContext.shadowBlur = 15;
  drawingContext.shadowColor = UI.active;
  snake.show();
  for (let f of foodArray) f.show();
  pop();

  updateDust();
  drawStatusPanel();
  drawConfidencePreview();
}

// ===========================
// 星星(食物)类：包含重生逻辑
// ===========================
class Food {
  constructor() {
    this.pick();
  }
  
  pick() {
    // 随机选择网格坐标
    this.pos = createVector(floor(random(cols)), floor(random(rows)));
    // 动画：重生的星星会有一个闪烁的初始状态
    this.birthFrame = frameCount; 
  }

  show() {
    let x = this.pos.x * scl + scl/2;
    let y = this.pos.y * scl + scl/2;
    
    // 呼吸动画
    let b = map(sin(frameCount * 0.2 + this.pos.x), -1, 1, 12, 25);
    
    // 绘制十字星光
    stroke(UI.star);
    strokeWeight(3);
    line(x - b, y, x + b, y);
    line(x, y - b, x, y + b);
    
    // 绘制核心
    fill(255);
    noStroke();
    ellipse(x, y, 8, 8);
  }
}

// ===========================
// 碰撞处理
// ===========================
function handleFoodCollision() {
  for (let f of foodArray) {
    if (snake.eat(f)) {
      score++;
      createDustExplosion(f.pos.x * scl + scl/2, f.pos.y * scl + scl/2);
      f.pick(); // 立即让这颗星在别处重生
    }
  }
}

// ===========================
// 交互与 HUD
// ===========================
function drawHUD() {
  let cx = width / 2, cy = height / 2, dz = 100;
  
  // 死区视觉引导
  noFill();
  stroke(255, 15);
  ellipse(cx, cy, dz * 2);

  if (hands && hands.length > 0) {
    gameStarted = true;
    let hand = hands[0];
    let tip = hand.index_finger_tip;
    
    // 坐标映射
    let fx = map(tip.x, 0, video.width, 0, width);
    let fy = map(tip.y, 0, video.height, 0, height);

    // 绘制食指骨架
    stroke(UI.active);
    strokeWeight(1.5);
    let joints = ['index_finger_mcp', 'index_finger_pip', 'index_finger_dip', 'index_finger_tip'];
    noFill();
    beginShape();
    for (let j of joints) {
      let pt = hand[j];
      vertex(map(pt.x, 0, video.width, 0, width), map(pt.y, 0, video.height, 0, height));
    }
    endShape();

    // 绘制准星
    fill(255); noStroke();
    ellipse(fx, fy, 8, 8);

    // 驾驶逻辑
    let dx = fx - cx, dy = fy - cy;
    if (dist(fx, fy, cx, cy) > dz) {
      if (abs(dx) > abs(dy)) {
        snake.dir(dx > 0 ? 1 : -1, 0);
      } else {
        snake.dir(0, dy > 0 ? 1 : -1);
      }
    }
  }
}

// ===========================
// 游戏核心对象与环境
// ===========================
class Snake {
  constructor() {
    this.x = floor(cols / 2); this.y = floor(rows / 2);
    this.xspeed = 0; this.yspeed = 0;
    this.tail = []; this.total = 15;
  }
  dir(x, y) { 
    // 防止180度掉头
    if (this.xspeed !== -x || this.yspeed !== -y) {
      this.xspeed = x; this.yspeed = y; 
    }
  }
  eat(f) { return dist(this.x, this.y, f.pos.x, f.pos.y) < 1; }
  update() {
    if (this.total === this.tail.length) this.tail.shift();
    this.tail.push(createVector(this.x, this.y));
    this.x = (this.x + this.xspeed + cols) % cols;
    this.y = (this.y + this.yspeed + rows) % rows;
    if (this.xspeed !== 0 || this.yspeed !== 0) {
      dustParticles.push(new Dust(this.x * scl + scl/2, this.y * scl + scl/2));
    }
  }
  show() {
    push(); colorMode(HSB, 360, 100, 100, 255);
    for (let i = 0; i < this.tail.length; i++) {
      let r = i / this.tail.length;
      fill((frameCount * 4 + i * 5) % 360, 75, 100, map(r, 0, 1, 0, 180));
      noStroke();
      ellipse(this.tail[i].x * scl + scl/2, this.tail[i].y * scl + scl/2, map(r, 0, 1, 2, scl*0.4));
    }
    pop();
    fill(255); ellipse(this.x * scl + scl/2, this.y * scl + scl/2, scl*0.3, scl*0.3);
  }
}

// --- 监控窗与状态栏 ---
function drawConfidencePreview() {
  let w = 160, h = 120, m = 25;
  let x = m, y = height - h - m;
  push();
  translate(x + w, y); scale(-1, 1);
  tint(0, 255, 255, 120);
  image(video, 0, 0, w, h);
  pop();
  noFill(); stroke(UI.active); rect(x, y, w, h);
}

function drawStatusPanel() {
  push();
  textFont("Courier New"); fill(UI.active); textSize(14); textAlign(LEFT, TOP);
  text(`[ GALAXY_OS ]`, 30, 30);
  text(`STARS: ${nf(score, 4)}`, 30, 55);
  text(`AI: ${isModelReady ? "READY" : "LOADING"}`, 30, 80);
  pop();
}

function initUniverse() {
  cols = floor(width / scl); rows = floor(height / scl);
  backgroundStars = [];
  for (let i = 0; i < 150; i++) backgroundStars.push(new BackgroundStar());
}

function updateDust() {
  for (let i = dustParticles.length - 1; i >= 0; i--) {
    dustParticles[i].update(); dustParticles[i].show();
    if (dustParticles[i].alpha <= 0) dustParticles.splice(i, 1);
  }
}

function createDustExplosion(x, y) {
  for (let i = 0; i < 12; i++) dustParticles.push(new Dust(x, y, color(UI.star)));
}

class Dust {
  constructor(x, y, col) {
    this.pos = createVector(x, y); this.vel = p5.Vector.random2D().mult(random(1, 3));
    this.alpha = 255; this.col = col || color(UI.active);
  }
  update() { this.pos.add(this.vel); this.alpha -= 8; }
  show() {
    noStroke(); fill(red(this.col), green(this.col), blue(this.col), this.alpha);
    ellipse(this.pos.x, this.pos.y, 2, 2);
  }
}

class BackgroundStar {
  constructor() { this.pos = createVector(random(width), random(height)); this.s = random(0.1, 0.4); }
  update() { this.pos.y += this.s; if (this.pos.y > height) this.pos.y = 0; }
  show() { stroke(100, 100, 255, 80); point(this.pos.x, this.pos.y); }
}

function windowResized() { resizeCanvas(windowWidth, windowHeight); initUniverse(); }