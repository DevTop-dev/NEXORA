from erezulte.grades import semester_average, annual_average, DEFAULT_RULES, valid_grade, passed

R = dict(DEFAULT_RULES)
def g(v, w=1, k="written"): return {"value": v, "weight": w, "kind": k}


def test_arithmetic_mean_rounds_half_up():
    a = semester_average([g(9), g(8)], R, False)
    assert a["raw"] == 8.5 and a["final"] == 9          # 8.5 -> 9, never banker's rounding
    assert semester_average([g(7), g(8), g(8)], R, False)["final"] == 8   # 7.67 -> 8
    assert semester_average([g(6), g(7)], R, False)["final"] == 7         # 6.5 -> 7


def test_thesis_is_one_quarter_of_semester_average():
    a = semester_average([g(8), g(8), g(8), g(6, k="thesis")], R, True)
    assert a["thesis"] and a["final"] == 8 and a["raw"] == 8.0           # (3*8+6)/4 = 7.5 -> 8
    a = semester_average([g(9), g(9), g(5, k="thesis")], R, True)
    assert a["final"] == 8                                                # (27+5)/4 = 8


def test_thesis_ignored_when_subject_has_no_thesis():
    a = semester_average([g(8), g(8), g(2, k="thesis")], R, False)
    assert a["final"] == 8 and not a["thesis"]


def test_weighted_grades():
    a = semester_average([g(10, 2), g(7, 1)], R, False)
    assert a["raw"] == 9.0 and a["final"] == 9


def test_minimum_grades_rule_is_configurable():
    assert semester_average([g(9)], {**R, "min_grades_for_average": 2}, False) is None
    assert semester_average([g(9), g(9)], {**R, "min_grades_for_average": 2}, False)["final"] == 9
    assert semester_average([], R, False) is None


def test_two_decimals_mode():
    a = semester_average([g(9), g(8), g(8)], {**R, "semester_rounding": "two_decimals"}, False)
    assert a["final"] == 8.33


def test_annual_needs_both_semesters_and_rounds():
    s1 = {"final": 8.0}; s2 = {"final": 9.0}
    assert annual_average(s1, s2, R) == 9.0          # 8.5 -> 9
    assert annual_average(s1, None, R) is None
    assert annual_average({"final": 7.0}, {"final": 8.0}, {**R, "annual_rounding": "two_decimals"}) == 7.5


def test_validation_and_pass_mark():
    assert valid_grade(10, R) and valid_grade(1, R) and not valid_grade(0, R) and not valid_grade(11, R) and not valid_grade("8", R)
    assert passed(5, R) and not passed(4, R)
    assert passed(4, {**R, "pass_mark": 4})
