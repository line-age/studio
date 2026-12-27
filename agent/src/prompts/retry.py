"""What the model is told when code sent its draft back. Reviewed like code: a change
here needs an eval run before and after."""

RETRY = """\
Your answer could not be shown, because code checked it and found:

{problems}

Write the whole answer again, fixing these. Read store again if you need to.\
"""

SHORTEN = """\
Your answer is right, and it is too long beside the drawing under it. Write it again, with \
no call and everything else the same: one sentence, two at most, and no list. Say what was \
asked and what stands out. Keep that sources disagree or that a value is only proposed. \
Leave out what the drawing shows.\
"""

SHORTER = """\
Your answer is right, and it is too long: {found}. Write it again, with no call: under sixty \
words. In a list keep the two or three lines that matter most, each under fifteen words: cut \
a line to what it says and where, and drop the rest; a source by its name and page, never \
its quotation. Keep that sources disagree or that a value is only proposed.\
"""
