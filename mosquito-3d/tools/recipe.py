from human import *
def lr(name,w): return {name:w, name.replace('/r-','/l-'):w}
def build():
    return Human(macro(.62,.55,-.1,{'asian':.75,'caucasian':.25}),{'nose/nose-scale-horiz-incr':.4,'nose/nose-volume-incr':.6,'nose/nose-scale-depth-incr':.5,'nose/nose-point-width-incr':.4,'nose/nose-hump-incr':.2,
        'neck/neck-double-incr':.8,'head/head-square':.35,'head/head-fat-incr':.25,'chin/chin-bones-incr':.35,'chin/chin-width-incr':.3,'chin/chin-prominent-incr':.25,**lr('ears/r-ear-scale-incr',.45),**lr('ears/r-ear-wing-incr',.45),'stomach/stomach-pregnant-incr':.22,
        **lr('cheek/r-cheek-bones-incr',.3)})
