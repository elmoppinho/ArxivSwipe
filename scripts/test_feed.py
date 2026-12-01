import unittest
from fetch_arxiv import parse_rss,merge,CATS
SAMPLE=b'''<rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:arxiv="http://arxiv.org/schemas/atom"><channel><pubDate>Fri, 23 Aug 2024 00:00:00 -0400</pubDate><item><title>A &amp; B</title><link>https://arxiv.org/abs/2408.12345</link><guid>oai:arXiv.org:2408.12345v1</guid><description>arXiv:2408.12345v1 Announce Type: new Abstract: Test abstract.</description><category>math.FA</category><category>math.OA</category><pubDate>Fri, 23 Aug 2024 00:00:00 -0400</pubDate><arxiv:announce_type>new</arxiv:announce_type><dc:creator>A. Author, B. Author</dc:creator></item></channel></rss>'''
class FeedTest(unittest.TestCase):
 def test_categories(self):
  self.assertEqual(CATS,['math.AP','math.FA','math-ph','math.SP'])
 def test_parse(self):
  d,rows=parse_rss(SAMPLE,'math.FA');date,p=rows[0];self.assertEqual(d,'2024-08-23');self.assertEqual(d,date);self.assertEqual(p['id'],'2408.12345v1');self.assertEqual(p['title'],'A & B');self.assertEqual(p['abstract'],'Test abstract.');self.assertEqual(p['authors'],['A. Author','B. Author']);self.assertEqual(p['categories'],['math.FA','math.OA'])
 def test_merge(self):
  _,rows=parse_rss(SAMPLE,'math.FA');p=rows[0][1];q={**p,'feeds':['math.OA'],'type':'cross'};r=merge(p,q);self.assertEqual(r['feeds'],['math.FA','math.OA']);self.assertEqual(r['type'],'new')
if __name__=='__main__':unittest.main()
