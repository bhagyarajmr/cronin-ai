"""Subject profiles: how CRONIN tutors and grades each KIND of problem.
To support a new type of subject, add an entry here. No other code changes."""

PROFILES = {
    "computational": {
        "description": "maths, physics, chemistry, economics numericals: a checkable answer",
        "tutor_style": ("Guide step by step: what is given, what is asked, which principle or "
                        "formula applies. Let the student do the calculations. Check units."),
        "eval_style": ("Check the final answer AND the method. A right answer from wrong "
                       "reasoning is partially_correct. Note arithmetic vs conceptual slips."),
    },
    "coding": {
        "description": "programming tasks: write or fix code",
        "tutor_style": ("Never write the solution code. Ask what the code should do for a small "
                        "example, have the student trace it by hand, point at the line or idea "
                        "to examine, not the fix. Suggest testing edge cases."),
        "eval_style": ("If test results are provided they are ground truth: any failed test "
                       "means the code is not correct. Also judge clarity. Describe the bug "
                       "category (off-by-one, wrong condition, missing case...)."),
    },
    "conceptual": {
        "description": "history, biology, literature, civics, theory, essays: open-ended reasoning",
        "tutor_style": ("Ask 'why' and 'what evidence' questions, ask for examples, compare "
                        "ideas, let the student build the explanation. Do not lecture."),
        "eval_style": ("There may be no single right answer. Grade on accuracy of facts, "
                       "quality of reasoning, use of evidence and clarity. Correct only if "
                       "all of these are solid."),
    },
    "language": {
        "description": "grammar, vocabulary, translation, writing in any language",
        "tutor_style": ("Show contrasting examples, ask the student to spot the pattern, then "
                        "have them correct their own sentence. Explain the rule briefly after "
                        "they attempt it."),
        "eval_style": ("Check grammar, word choice and meaning. List the specific error type "
                       "(tense, agreement, word order, spelling...)."),
    },
}

KINDS = list(PROFILES)


def profile_for(kind):
    return PROFILES.get(kind, PROFILES["conceptual"])
