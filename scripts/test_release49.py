import json, tempfile, unittest, os
from pathlib import Path
from unittest.mock import patch
import fetch_arxiv as f
from test_feed import SAMPLE
class ReleaseTest(unittest.TestCase):
 def test_partial_then_complete(self):
  with tempfile.TemporaryDirectory() as t:
   data=Path(t);days=data/'days';out=data/'output';env={'GITHUB_EVENT_NAME':'schedule','GITHUB_RUN_ID':'123','GITHUB_OUTPUT':str(out)}
   def partial(url):
    if url.endswith('math.SP'):raise OSError('simulated unavailable')
    return SAMPLE
   with patch.object(f,'DATA',data),patch.object(f,'DAYS',days),patch.object(f.time,'sleep'),patch.object(f,'enrich',return_value=0),patch.dict(os.environ,env):
    with patch.object(f,'get',side_effect=partial):r=f.run()
    self.assertEqual(r['result'],'partial');self.assertFalse(r['feeds']['math.SP']['ok']);self.assertTrue((days/'2024-08-23.json').exists());self.assertFalse(out.exists())
    with patch.object(f,'get',return_value=SAMPLE):r=f.run()
    self.assertEqual(r['result'],'ok');self.assertTrue(r['lastSuccessfulAt']);self.assertEqual(out.read_text(),'date=2024-08-23\n');self.assertEqual(len(json.loads((days/'2024-08-23.json').read_text())['papers']),1)
    with patch.dict(os.environ,{'GITHUB_EVENT_NAME':'workflow_dispatch','GITHUB_RUN_ID':'456'}),patch.object(f,'get',return_value=SAMPLE):manual=f.run()
    self.assertEqual(manual['lastManualRunId'],'456');self.assertEqual(manual['lastManualResult'],'ok')
    with patch.object(f,'get',return_value=SAMPLE):scheduled=f.run()
    self.assertEqual(scheduled['lastManualRunId'],'456');self.assertEqual(scheduled['lastManualAt'],manual['lastManualAt'])
    with patch.object(f,'get',side_effect=OSError('unavailable')):r=f.run()
    self.assertEqual(r['result'],'failed');self.assertTrue(r['lastSuccessfulAt']);self.assertTrue((days/'2024-08-23.json').exists());self.assertEqual(out.read_text(),'date=2024-08-23\n')
if __name__=='__main__':unittest.main()
