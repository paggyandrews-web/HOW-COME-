import json,sys
for arg in sys.argv[1:]:
    pid,qs=arg.split(":"); d=json.load(open(f"drafts/{pid}.json",encoding="utf-8"))
    Q=d["questions"] if isinstance(d,dict) else d
    for q in Q:
        if str(q["questionNumber"]) in qs.split(","):
            print(f'--- {pid} Q{q["questionNumber"]} [{q["correctAnswer"]}]\n{q["questionText"]}\nA {q["optionA"]}\nB {q["optionB"]}\nC {q["optionC"]}\nD {q["optionD"]}')
