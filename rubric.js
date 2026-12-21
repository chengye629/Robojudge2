export const ROUND = Object.freeze({ id: "pilot-01", version: "rubric-1", title: "机器人视频试跑", target: 3 });

export const types = {
  score: "单视频评分",
  compare: "视频比较",
  stages: "阶段成败"
};

const options = (rows) => rows.map(([value, label, detail]) => ({ value, label, detail }));

const physical = {
  id: "physics",
  label: "物理合理性",
  criterion: "看动作和接触。留意物体有没有穿过去、突然消失或跳到另一处。",
  options: options([
    [1,"整段都不对","物体反复变形或跳位，主要动作都接不上。"],
    [2,"关键动作不对","关键动作出现明显错误，如方块穿过夹爪或瞬间移位。"],
    [3,"一处明显异常","某一小段明显不对，前后主要动作还看得懂。"],
    [4,"只有小问题","能指出一点小异常，没影响抓取、搬运等主要动作。"],
    [5,"没看到异常","画面里看得见的接触和运动都合理。"]
  ])
};

const goal = {
  id: "instruction",
  label: "指令完成度",
  criterion: "看东西拿对没有，最后有没有放到指定位置。",
  options: options([
    [1,"没做这件事","没开始做指令里的事，或完全做了别的事。"],
    [2,"做错了","动手了，但拿错东西或做错关键一步。"],
    [3,"做到一半","做对了前一部分，最后没达到要求。"],
    [4,"差一个小细节","主要目标做到了，只漏了非关键要求。"],
    [5,"做成了","东西、动作和最后状态都符合指令。"]
  ])
};

const stageOptions = options([
  ["success","成功","这一步做成了。"],
  ["failed","失败","做了这一步，但没做成。"],
  ["na","不适用","视频里没做到这一步。"]
]);

const stage = (id, label, criterion) => ({id, label, criterion, options:stageOptions});
const doneOptions = options([
  ["success","成功","所有必需步骤均有证据，且最终状态正确。"],
  ["failed","失败","至少一项必需条件未成立。"]
]);

export const taskText = "用夹爪把红色方块放进绿色托盘。";
export const expected = "结束时红方块留在托盘内，夹爪已松开。";
const view = (id, label = "正面") => ({id, label});
const episode = (id, ...views) => ({id, views});
const e1 = episode("e01",view("s01"));
const e2 = episode("e02",view("s02"));
const e3 = episode("e03",view("s03"));
const e4 = episode("e04",view("s04"));
const multi1 = episode("e05",view("s01"),view("s06","俯视"));
const multi2 = episode("e06",view("s04"),view("s07","俯视"));

export const compare = {
  id:"preference", label:"哪一局更完整地完成任务？",
  criterion:"只比这件事做得怎么样。结果一样就选并列。"
};

const pack = (id, type, episodes, questions) => ({id, type, episodes, questions, source:"桌面机器人演示", prompt:taskText, expected});
const stages = [
  stage("grasp","阶段 1 · 抓取","夹爪实际夹住红方块，红方块离开台面。"),
  stage("move","阶段 2 · 搬运","夹持中的红方块移动到托盘上方。"),
  stage("release","阶段 3 · 放置","夹爪松开，红方块留在绿色托盘内。"),
  {id:"overall",label:"整局成败",criterion:expected,options:doneOptions}
];

export const TASKS = [
  pack("S-01","score",[e1],[physical,goal]),
  pack("S-02","score",[e2],[physical,goal]),
  pack("C-01","compare",[e1,e2],[compare]),
  pack("C-02","compare",[e3,e4],[compare]),
  pack("R-01","stages",[multi1],stages),
  pack("R-02","stages",[multi2],stages)
];

export const TRAINING = {
  id:"training",type:"training",episodes:[episode("practice",view("s05"))],prompt:taskText,expected,
  questions:[
    {id:"completion",label:"视频里，指令完成了吗？",criterion:"观察红方块最后的位置。",options:doneOptions},
    stage("practice_release","放置阶段怎么填？","先确认机器人是否进入放置阶段。")
  ],
  answer:{completion:"failed",practice_release:"na"}
};

export function questionOptions(question, order) {
  if (question.id !== "preference") return question.options;
  return [...order.map((id,index)=>({value:id,label:"视频 "+String.fromCharCode(65+index)})),{value:"tie",label:"并列"}];
}
