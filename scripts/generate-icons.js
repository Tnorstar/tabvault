// Tab Session Manager - Icon Generator
// 使用 sharp 库生成 PNG 图标

const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

const sizes = [16, 32, 48, 128];
const outputDir = path.join(__dirname, '..', 'assets', 'icons');

// 确保输出目录存在
if (!fs.existsSync(outputDir)) {
  fs.mkdirSync(outputDir, { recursive: true });
}

// SVG 图标模板（渐变背景 + 图标）
const svgIcon = `
<svg width="128" height="128" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="grad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" style="stop-color:#667eea"/>
      <stop offset="100%" style="stop-color:#764ba2"/>
    </linearGradient>
  </defs>
  
  <!-- 背景 -->
  <rect width="128" height="128" rx="20" fill="url(#grad)"/>
  
  <!-- 图标：层叠的文件/标签 -->
  <g transform="translate(32, 32)">
    <!-- 第一层 -->
    <rect x="0" y="0" width="64" height="64" rx="8" fill="rgba(255,255,255,0.3)" stroke="white" stroke-width="2"/>
    <!-- 第二层 -->
    <rect x="8" y="8" width="64" height="64" rx="8" fill="rgba(255,255,255,0.4)" stroke="white" stroke-width="2"/>
    <!-- 第三层 -->
    <rect x="16" y="16" width="48" height="48" rx="6" fill="rgba(255,255,255,0.6)" stroke="white" stroke-width="2"/>
    
    <!-- 小圆点（标签标记） -->
    <circle cx="22" cy="22" r="4" fill="#f59e0b"/>
    <circle cx="34" cy="22" r="4" fill="#10b981"/>
    <circle cx="46" cy="22" r="4" fill="#3b82f6"/>
  </g>
</svg>
`;

// 生成各尺寸图标
async function generateIcons() {
  console.log('开始生成图标...');
  
  for (const size of sizes) {
    const outputPath = path.join(outputDir, `icon${size}.png`);
    
    await sharp(Buffer.from(svgIcon))
      .resize(size, size)
      .png()
      .toFile(outputPath);
    
    console.log(`✅ 已生成: icon${size}.png`);
  }
  
  console.log('🎉 所有图标生成完成！');
}

generateIcons().catch(console.error);