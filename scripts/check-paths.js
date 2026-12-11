// ============================================================
//  scripts/check-paths.js —— 静态自检
//  校验：JSON 合法性、页面文件、tabBar 路径、组件路径、require 目标
//  用法：node scripts/check-paths.js
// ============================================================
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
process.chdir(root);

const problems = [];

function walk(dir, out) {
  fs.readdirSync(dir, { withFileTypes: true }).forEach(function (entry) {
    if (entry.name === 'node_modules' || entry.name === '.git') {
      return;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, out);
    } else {
      out.push(full);
    }
  });
  return out;
}

const files = walk(root, []);

// 1. JSON 合法性
files
  .filter(function (file) {
    return file.endsWith('.json');
  })
  .forEach(function (file) {
    try {
      JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (error) {
      problems.push('JSON 解析失败 ' + path.relative(root, file) + '：' + error.message);
    }
  });

// 2. app.json 的 pages 与 tabBar
const app = JSON.parse(fs.readFileSync('app.json', 'utf8'));
app.pages.forEach(function (page) {
  ['.js', '.json', '.wxml', '.wxss'].forEach(function (ext) {
    if (!fs.existsSync(page + ext)) {
      problems.push('缺少页面文件 ' + page + ext);
    }
  });
});
((app.tabBar && app.tabBar.list) || []).forEach(function (item) {
  if (app.pages.indexOf(item.pagePath) < 0) {
    problems.push('tabBar 路径未在 pages 中注册：' + item.pagePath);
  }
  if (item.iconPath && !fs.existsSync(item.iconPath)) {
    problems.push('tabBar 图标不存在：' + item.iconPath);
  }
});

// 3. usingComponents 绝对路径
files
  .filter(function (file) {
    return file.endsWith('.json');
  })
  .forEach(function (file) {
    let json;
    try {
      json = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (error) {
      return;
    }
    const using = json.usingComponents || {};
    Object.keys(using).forEach(function (name) {
      const target = using[name];
      if (String(target).charAt(0) !== '/') {
        return;
      }
      const base = path.join(root, target);
      ['.js', '.json', '.wxml'].forEach(function (ext) {
        if (!fs.existsSync(base + ext)) {
          problems.push('组件缺失 ' + target + ext + '（声明于 ' + path.relative(root, file) + '）');
        }
      });
    });
  });

// 4. require 相对路径可解析
files
  .filter(function (file) {
    return file.endsWith('.js');
  })
  .forEach(function (file) {
    const source = fs.readFileSync(file, 'utf8');
    const regex = /require\((['"])(.+?)\1\)/g;
    let match = regex.exec(source);
    while (match) {
      const target = match[2];
      if (target.charAt(0) === '.') {
        const resolved = path.resolve(path.dirname(file), target);
        const exists =
          fs.existsSync(resolved) ||
          fs.existsSync(resolved + '.js') ||
          fs.existsSync(path.join(resolved, 'index.js'));
        if (!exists) {
          problems.push('require 目标不存在 ' + target + '（' + path.relative(root, file) + '）');
        }
      }
      match = regex.exec(source);
    }
  });

if (problems.length) {
  console.error('发现 ' + problems.length + ' 个问题：\n' + problems.join('\n'));
  process.exit(1);
}
console.log('✓ 静态检查通过（JSON / 页面文件 / tabBar / 组件 / require）');
