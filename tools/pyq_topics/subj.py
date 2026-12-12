"""Read the SUBJ chapter table out of COMBINED PDF/_tools/build_topic.py without running it."""
import ast
SRC = 'C:/CORNER STONE/COMBINED PDF/_tools/build_topic.py'

def load_subj():
    tree = ast.parse(open(SRC, encoding='utf-8').read())
    env = {}
    for node in tree.body:
        if isinstance(node, ast.Assign) and len(node.targets) == 1 and isinstance(node.targets[0], ast.Name):
            name = node.targets[0].id
            if name.isupper():
                try:
                    env[name] = eval(compile(ast.Expression(node.value), SRC, 'eval'), {'dict': dict, 'range': range}, env)
                except Exception:
                    pass
    return env['SUBJ']
