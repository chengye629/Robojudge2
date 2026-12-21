import { t as msg } from "./i18n.js?v=7";

export const ROUND = Object.freeze({ id: "pilot-01", version: "rubric-1", title: msg("Robojudge2 试跑"), target: 3 });

export const types = {
  score: msg("单视频"),
  compare: msg("视频比较")
};

export const taskQueue = task => ["stages","qa"].includes(task?.type)?"score":task?.type;

const options = (rows) => rows.map(([value, label, detail]) => ({ value, label, detail }));

const physical = {
  id: "physics",
  label: msg("物理合理性"),
  criterion: msg("看动作和接触。留意物体有没有穿过去、突然消失或跳到另一处。"),
  options: options([
    [1,msg("整段都不对"),msg("物体反复变形或跳位，主要动作都接不上。")],
    [2,msg("关键动作不对"),msg("关键动作出现明显错误，如方块穿过夹爪或瞬间移位。")],
    [3,msg("一处明显异常"),msg("某一小段明显不对，前后主要动作还看得懂。")],
    [4,msg("只有小问题"),msg("能指出一点小异常，没影响抓取、搬运等主要动作。")],
    [5,msg("没看到异常"),msg("画面里看得见的接触和运动都合理。")]
  ])
};

const goal = {
  id: "instruction",
  label: msg("指令完成度"),
  criterion: msg("看东西拿对没有，最后有没有放到指定位置。"),
  options: options([
    [1,msg("没做这件事"),msg("没开始做指令里的事，或完全做了别的事。")],
    [2,msg("做错了"),msg("动手了，但拿错东西或做错关键一步。")],
    [3,msg("做到一半"),msg("做对了前一部分，最后没达到要求。")],
    [4,msg("差一个小细节"),msg("主要目标做到了，只漏了非关键要求。")],
    [5,msg("做成了"),msg("东西、动作和最后状态都符合指令。")]
  ])
};

const stageOptions = options([
  ["success",msg("成功"),msg("这一步做成了。")],
  ["failed",msg("失败"),msg("做了这一步，但没做成。")],
  ["na",msg("不适用"),msg("视频里没做到这一步。")]
]);

const stage = (id, label, criterion) => ({id, label, criterion, options:stageOptions});
const doneOptions = options([
  ["success",msg("成功"),msg("所有必需步骤均有证据，且最终状态正确。")],
  ["failed",msg("失败"),msg("至少一项必需条件未成立。")]
]);

export const taskText = msg("用夹爪把红色方块放进绿色托盘。");
export const expected = msg("结束时红方块留在托盘内，夹爪已松开。");
const view = (id, label = msg("正面")) => ({id, label});
const episode = (id, ...views) => ({id, views});
const e1 = episode("e01",view("s01"));
const e2 = episode("e02",view("s02"));
const e3 = episode("e03",view("s03"));
const e4 = episode("e04",view("s04"));
const multi1 = episode("e05",view("s01"),view("s06",msg("俯视")));
const multi2 = episode("e06",view("s04"),view("s07",msg("俯视")));

export const compare = {
  id:"preference", label:msg("哪一局更完整地完成任务？"),
  criterion:msg("只比这件事做得怎么样。结果一样就选并列。")
};

const pack = (id, type, episodes, questions) => ({id, type, episodes, questions, source:msg("桌面机器人演示"), prompt:taskText, expected});
const stages = [
  stage("grasp",msg("阶段 1 · 抓取"),msg("夹爪实际夹住红方块，红方块离开台面。")),
  stage("move",msg("阶段 2 · 搬运"),msg("夹持中的红方块移动到托盘上方。")),
  stage("release",msg("阶段 3 · 放置"),msg("夹爪松开，红方块留在绿色托盘内。")),
  {id:"overall",label:msg("整局成败"),criterion:expected,options:doneOptions}
];
const firstFailure = {
  id:"qa_first_failure",kind:"qa",
  label:msg("最早在哪一步没做成？"),
  criterion:msg("按抓取、搬运、放置的顺序判断。机器人没开始就选「未开始」。"),
  wholeClipAnswers:["not_started"],
  options:options([
    ["not_started",msg("未开始")],["grasp",msg("没抓起来")],
    ["move",msg("搬运失败")],["release",msg("放置失败")],["complete",msg("都做成了")]
  ])
};
const compareGoal = {
  id:"qa_compare_goal",kind:"qa",choiceMode:"episodes",
  label:msg("哪一局把红方块放进了托盘？"),
  criterion:msg("看结尾红方块的位置和夹爪。两局结果相同就选「并列」。")
};

export const TASKS = [
  pack("S-01","score",[e1],[physical,goal]),
  pack("S-02","score",[e2],[physical,goal]),
  pack("C-01","compare",[e1,e2],[compare]),
  pack("C-02","compare",[e3,e4],[compare]),
  pack("R-01","stages",[multi1],stages),
  pack("R-02","stages",[multi2],stages),
  pack("Q-01","qa",[multi2],[firstFailure]),
  pack("Q-02","compare",[e1,e2],[compareGoal])
];

export const TRAINING = {
  id:"training",type:"training",episodes:[episode("practice",view("s05"))],prompt:taskText,expected,
  questions:[
    {id:"completion",label:msg("视频里，指令完成了吗？"),criterion:msg("观察红方块最后的位置。"),options:doneOptions},
    stage("practice_release",msg("放置阶段怎么填？"),msg("先确认机器人是否进入放置阶段。"))
  ],
  answer:{completion:"failed",practice_release:"na"}
};

export function questionOptions(question, order) {
  if (question.id !== "preference" && question.choiceMode!=="episodes") return question.options;
  return [...order.map((id,index)=>({value:id,label:msg("视频 ")+String.fromCharCode(65+index)})),{value:"tie",label:msg("并列")}];
}

export const issueCategories = Object.freeze({
  playback:msg("视频无法观看"),
  hidden:msg("关键画面不可见"),
  unclear:msg("题目有歧义"),
  sync:msg("视角不同步")
});

export function issueText(record) {
  const label=issueCategories[record.reportCategory];
  return label ? label+" · "+record.report : record.report;
}
