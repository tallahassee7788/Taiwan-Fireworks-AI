import unittest
from datetime import datetime, timezone
from build_cwa_stations import rows, STATIONS
class TestFourStations(unittest.TestCase):
    def test_selection_and_invalid(self):
        now=datetime.now(timezone.utc)
        def station(sid, **weather):
            return {'StationId':sid,'ObsTime':{'DateTime':now.isoformat()},'WeatherElement':weather}
        data={'records':{'Station':[station(sid,WindSpeed=3,WindDirection=359,AirTemperature=18,RelativeHumidity=78,Now={'Precipitation':0},GustInfo={'PeakGustSpeed':5}) for sid in STATIONS]+[station('other',WindSpeed=1)]}}
        parsed=rows(data,'O-A0003-001',now)
        self.assertEqual({p['id'] for p in parsed},set(STATIONS))
        self.assertTrue(all(p['dir']==359 and p['rain']==0 for p in parsed))
        data={'records':{'Station':[station('CAAK50',WindSpeed=-99,WindDirection=-99,AirTemperature=18,RelativeHumidity=-99,Weather='-99')]}}
        p=rows(data,'O-A0001-001',now)[0]
        self.assertIsNone(p['speed']);self.assertIsNone(p['dir']);self.assertIsNone(p['humidity']);self.assertIsNone(p['weather'])
    def test_calm_and_missing(self):
        now=datetime.now(timezone.utc)
        data={'records':{'Station':[{'StationId':'C0AK30','ObsTime':{'DateTime':now.isoformat()},'WeatherElement':{'WindSpeed':0,'WindDirection':0}}]}}
        self.assertEqual(rows(data,'O-A0001-001',now)[0]['speed'],0)
        self.assertEqual(rows({},'O-A0001-001',now),[])
if __name__=='__main__': unittest.main()
