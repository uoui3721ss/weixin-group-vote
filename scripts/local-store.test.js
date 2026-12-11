// ============================================================
//  scripts/local-store.test.js —— 本地数据层功能测试
//  用最小 wx Storage 桩跑通：创建 → 校验 → 投票 → 重复投票 → 结束 → 我的
//  用法：node scripts/local-store.test.js
// ============================================================
const path = require('path');

const ROOT = path.join(__dirname, '..');
const storage = {};
let currentVoter = 'u_creator';

global.wx = {
  getStorageSync: function (key) {
    if (storage[key] === undefined) {
      return '';
    }
    return JSON.parse(JSON.stringify(storage[key]));
  },
  setStorageSync: function (key, value) {
    storage[key] = JSON.parse(JSON.stringify(value));
  },
};

global.getApp = function () {
  return {
    getVoterId: function () {
      return currentVoter;
    },
  };
};

const localStore = require(path.join(ROOT, 'services/local-store.js'));
const format = require(path.join(ROOT, 'utils/format.js'));

let passed = 0;
const failures = [];

function check(name, condition, extra) {
  if (condition) {
    passed += 1;
    console.log('  ✓ ' + name);
  } else {
    failures.push(name + (extra ? ' → ' + JSON.stringify(extra) : ''));
    console.log('  ✗ ' + name + (extra ? ' → ' + JSON.stringify(extra) : ''));
  }
}

function expectError(name, fn, expectedFragment) {
  try {
    fn();
    check(name, false, '未抛出异常');
  } catch (error) {
    check(name, String(error.message).indexOf(expectedFragment) >= 0, error.message);
  }
}

console.log('[1] 创建投票');
check('初始列表为空', localStore.listVotes().length === 0);

const vote = localStore.createVote({
  title: '周末团建去哪儿',
  desc: '可选两项',
  options: ['爬山', '剧本杀', '桌游'],
  multiple: true,
  maxChoices: 2,
  anonymous: false,
  deadline: null,
  creatorName: '小林',
});
check('返回 3 个选项', vote.options.length === 3, vote.options);
check('单选/多选标记正确', vote.multiple === true && vote.maxChoices === 2);
check('创建者即本人', vote.isMine === true && vote.creatorId === 'u_creator');
check('初始票数为 0', vote.totalCount === 0 && vote.voterCount === 0 && vote.hasVoted === false);
check('状态为进行中', vote.isExpired === false && vote.status === 'open');

const voteId = vote.id;

console.log('[2] 表单校验');
expectError(
  '标题为空被拦截',
  function () {
    localStore.createVote({ title: '  ', options: ['a', 'b'] });
  },
  '请填写投票标题'
);
expectError(
  '选项不足被拦截',
  function () {
    localStore.createVote({ title: 't', options: ['a', ''] });
  },
  '至少需要 2 个选项'
);
expectError(
  '重复选项被拦截',
  function () {
    localStore.createVote({ title: 't', options: ['a', 'a'] });
  },
  '重复'
);
expectError(
  '过去时间被拦截',
  function () {
    localStore.createVote({ title: 't', options: ['a', 'b'], deadline: Date.now() - 1000 });
  },
  '截止时间必须晚于当前时间'
);

console.log('[3] 本人投票');
const afterFirst = localStore.submitVote(voteId, ['o_1', 'o_3'], '小林');
check('hasVoted 变 true', afterFirst.hasVoted === true);
check('myOptionIds 记录选择', afterFirst.myOptionIds.join(',') === 'o_1,o_3', afterFirst.myOptionIds);
check('票数统计正确', afterFirst.totalCount === 2 && afterFirst.voterCount === 1, {
  totalCount: afterFirst.totalCount,
  voterCount: afterFirst.voterCount,
});
check('选项票数落到对应项', afterFirst.options[0].count === 1 && afterFirst.options[2].count === 1);

console.log('[4] 重复投票与多选上限');
expectError(
  '同一人重复投票被拦截',
  function () {
    localStore.submitVote(voteId, ['o_2'], '小林');
  },
  '你已参与过该投票'
);

currentVoter = 'u_other';
expectError(
  '超出多选上限被拦截',
  function () {
    localStore.submitVote(voteId, ['o_1', 'o_2', 'o_3'], '路人');
  },
  '最多只能选择 2 项'
);
expectError(
  '选择不存在的选项被拦截',
  function () {
    localStore.submitVote(voteId, ['o_9'], '路人');
  },
  '请先选择选项'
);

console.log('[5] 第二个人投票');
const afterSecond = localStore.submitVote(voteId, ['o_2'], '阿强');
check('参与人数累加', afterSecond.voterCount === 2, afterSecond.voterCount);
check('总票数为 3', afterSecond.totalCount === 3, afterSecond.totalCount);
check(
  '第二人视角 hasVoted 为 true 且是自己的选择',
  afterSecond.hasVoted && afterSecond.myOptionIds.join(',') === 'o_2'
);
check('第二人不是发起人', afterSecond.isMine === false);

console.log('[6] 结束投票');
expectError(
  '非发起人不能结束',
  function () {
    localStore.closeVote(voteId);
  },
  '只有发起人可以结束投票'
);

currentVoter = 'u_creator';
const closed = localStore.closeVote(voteId);
check('状态变为已结束', closed.isClosed === true && closed.isExpired === true);
expectError(
  '结束后不能再投票',
  function () {
    currentVoter = 'u_other2';
    localStore.submitVote(voteId, ['o_1'], '后来的人');
  },
  '投票已结束'
);

console.log('[7] 我的投票');
currentVoter = 'u_creator';
const mine = localStore.myVotes();
check('我发起 1 个', mine.created.length === 1, mine.created.length);
check('我参与 1 个', mine.joined.length === 1, mine.joined.length);

currentVoter = 'u_other';
const mineOther = localStore.myVotes();
check('参与者没有发起记录', mineOther.created.length === 0);
check('参与者有 1 条参与记录', mineOther.joined.length === 1);

console.log('[8] 工具函数');
check('toPercent(1, 0) = 0', format.toPercent(1, 0) === 0);
check('toPercent(2, 3) = 67', format.toPercent(2, 3) === 67);
check('过去时间显示已结束', format.formatRemaining(Date.now() - 1000) === '已结束');
check('不限期文案', format.formatDeadline(null) === '不限期');
check(
  'toTimestamp 本地时间解析',
  format.toTimestamp('2026-01-08', '18:30') === new Date(2026, 0, 8, 18, 30, 0, 0).getTime()
);
check('truncate 截断', format.truncate('abcdef', 3) === 'abc…');

console.log('\n通过 ' + passed + ' 项，失败 ' + failures.length + ' 项');
if (failures.length) {
  console.log('失败项：\n' + failures.join('\n'));
  process.exit(1);
}
