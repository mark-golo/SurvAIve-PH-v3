"""Chapter content for the SurvAIve PH User's Manual, in reading order."""
from . import front, ch_start, ch_victim, ch_responder, ch_admin, ch_agency, ch_camp, ch_reference

CHAPTERS = (ch_start.BLOCKS + ch_victim.BLOCKS + ch_responder.BLOCKS + ch_admin.BLOCKS
            + ch_agency.BLOCKS + ch_camp.BLOCKS + ch_reference.BLOCKS)
APPENDICES = ch_reference.APPENDICES
