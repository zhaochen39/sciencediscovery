import numpy as np

def equation(omega, c, v, params):
    return params[0] * omega + params[1] * c + params[2] * v + params[3]
