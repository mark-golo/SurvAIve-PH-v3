"""Tiny content vocabulary for the manual chapters.

Every block is a tuple understood by build_manual.py. Inline **bold** is supported
inside any text.
"""


def H1(t): return ("h1", t)
def H2(t): return ("h2", t)
def H3(t): return ("h3", t)
def APPX(t): return ("appx", t)          # appendix heading, e.g. "Appendix A. Role Permission Matrix"
def P(t): return ("p", t)
def B(*items): return ("bullets", list(items))
def STEPS(*items): return ("steps", list(items))
def NOTE(t): return ("note", "Note", t)
def TIP(t): return ("note", "Tip", t)
def IMPORTANT(t): return ("note", "Important", t)
def ANDROID(t): return ("note", "Android app only", t)
def F(shot_id, caption=None): return ("fig", shot_id, caption)


def T(caption, header, rows, widths=None):
    """Table with a caption above it. widths in cm (sum ≈ 15.9)."""
    return ("table", caption, header, rows, widths)


def DEF(*pairs):
    """Two-column term/description table without a caption (used for field lists)."""
    return ("deftable", list(pairs))
